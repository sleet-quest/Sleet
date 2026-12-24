import { parseArgs } from 'node:util';
import { formatUnits, zeroAddress } from 'viem';
import { checkSpend, cleanText, connect, explain, readAddress, readAgent, readAgentId, readPhase, readVault, SleetError } from './core.js';

const HELP = `sleet reads Sleet vaults on Robinhood Chain. It is read-only and never asks for a key.

  sleet status                               the phase, the last closing bell and the next bell
  sleet vault <address>                      balance, agents, and what each can spend now
  sleet check <vault> <agent> <to> <amount>  would this spend go through? exit code 0 for yes, 1 for no
  sleet verify <agentId>                     rebuilds an agent's hash chain and compares it with the registry

  --json             print JSON instead of words
  --asset <address>  for check: a token instead of ETH
  --help, --version

Any error also ends with exit code 1. Settings, all optional: SLEET_RPC_URL, SLEET_CLOCK_ADDRESS,
SLEET_REGISTRY_ADDRESS, SLEET_FACTORY_ADDRESS, SLEET_START_BLOCK.`;
export const VERSION = '0.1.0';

const newYork = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit',
});
const bell = (t) => `${newYork.format(t * 1000)}, New York time`;
const iso = (t) => (t === null ? null : new Date(t * 1000).toISOString());

export function duration(seconds) {
  const s = Math.max(0, seconds);
  const parts = [[Math.floor(s / 86_400), 'd'], [Math.floor(s / 3600) % 24, 'h'], [Math.floor(s / 60) % 60, 'min']];
  return parts.filter(([n]) => n).map(([n, unit]) => `${n} ${unit}`).join(' ') || 'less than a minute';
}

/** An amount with the asset's name. A token chose its own name, so it stands in quotes with its address. */
function money(units, { asset, symbol, decimals, native }) {
  if (native) return `${formatUnits(units, 18)} ETH`;
  const name = `“${cleanText(symbol, 20) || 'unnamed'}” (${asset})`;
  return decimals === null ? `${units} of the smallest unit of ${name}` : `${formatUnits(units, decimals)} ${name}`;
}

const MARKET = ['New York is open.', 'New York is shut for the night.', 'New York is shut for a weekend or a holiday, or the calendar has run out.'];

async function status(ctx) {
  const m = await readPhase(ctx);
  return {
    json: { phase: m.name, blockTime: iso(m.time), lastClosingBell: iso(m.lastClose), nextBell: iso(m.nextBell), nextBellIs: m.nextBell ? (m.phase === 0 ? 'closing' : 'opening') : null },
    lines: [
      `Phase: ${m.name}. ${MARKET[m.phase]}`,
      `Last closing bell: ${m.lastClose ? bell(m.lastClose) : 'none on the calendar'}`,
      m.nextBell
        ? `Next bell: ${m.phase === 0 ? 'closing' : 'opening'}, ${bell(m.nextBell)}, in ${duration(m.nextBell - m.time)}`
        : 'Next bell: none on the calendar. Vaults stay in deep freeze until sessions are added.',
    ],
  };
}

async function vault(ctx, [address]) {
  const v = await readVault(ctx, readAddress(address, 'vault'));
  const lines = [
    `Vault ${v.address}`,
    `Owner ${v.owner}`,
    `Balance: ${formatUnits(v.balance, 18)} ETH. Cap for deposits: ${formatUnits(v.ethCap, 18)} ETH.`,
    `Phase: ${v.market.name}.${v.frozen ? ' The owner has frozen this vault.' : ''}`,
  ];
  if (!v.agents.length) lines.push('No agent has been given a limit yet.');
  for (const a of v.agents) {
    lines.push('', `Agent ${a.agent}${a.frozen ? ', frozen by the owner' : ''}`);
    if (!a.limits.length) lines.push('  It has no limit now.');
    for (const l of a.limits) {
      lines.push(`  Can spend now, in one go: ${money(l.available, l)}`);
      lines.push(`  ${l.expired ? 'Its permission ended' : 'Its permission ends'} ${iso(l.policy.expiry)}`);
    }
    lines.push(a.recipients.length ? `  May pay: ${a.recipients.join(', ')}` : '  It has nobody it may pay.');
  }
  return {
    json: {
      vault: v.address, owner: v.owner, frozen: v.frozen, balanceWei: v.balance, ethCapWei: v.ethCap, phase: v.market.name,
      agents: v.agents.map((a) => ({
        agent: a.agent, frozen: a.frozen, recipients: a.recipients,
        limits: a.limits.map((l) => ({
          asset: l.asset, symbol: cleanText(l.symbol, 20) || null, decimals: l.decimals, availableUnits: l.available,
          perSpendUnits: l.policy.perSpend, perDayUnits: l.policy.perDay, lifetimeUnits: l.policy.lifetime, spentTotalUnits: l.policy.spentTotal,
          frostBps: l.policy.frostBps, deepBps: l.policy.deepBps, expires: iso(l.policy.expiry), expired: l.expired,
        })),
      })),
    },
    lines,
  };
}

async function check(ctx, [vaultText, agent, to, amount], { asset }) {
  const r = await checkSpend(ctx, {
    vault: readAddress(vaultText, 'vault'), agent: readAddress(agent, 'agent'), to: readAddress(to, 'receiver'), amount,
    asset: asset ? readAddress(asset, 'asset') : zeroAddress,
  });
  return {
    code: r.ok ? 0 : 1,
    json: { ok: r.ok, verdict: r.verdict, words: r.words, vault: r.vault, agent: r.agent, to: r.to, asset: r.asset, amountUnits: r.units, phase: r.phase },
    lines: [`${r.ok ? 'Yes' : 'No'}. ${r.words}`, `Asked for ${money(r.units, r)}. Phase: ${r.phase}.`],
  };
}

async function verify(ctx, [text]) {
  const a = await readAgent(ctx, readAgentId(text));
  const lines = [`Agent ${a.id}, named “${cleanText(a.name, 48)}” by its builder${a.retired ? ', retired' : ''}`];
  for (const v of a.versions) {
    lines.push(`Version ${v.version}: ${v.flakes} ${v.flakes === 1n ? 'flake' : 'flakes'}. ${v.ok ? 'The hashes match.' : `The hashes do not match, from flake ${v.broken} on.`}`);
    lines.push(`  rebuilt  ${v.rebuilt}`, `  registry ${v.registry}`);
  }
  lines.push(a.ok
    ? a.versions.some((v) => v.flakes) ? 'The record is whole: no flake is missing or changed.' : 'There are no flakes yet, so there is nothing to compare.'
    : 'The events this RPC sent do not add up to what the registry stores. Ask another RPC with SLEET_RPC_URL before you blame the agent.');
  return {
    code: a.ok ? 0 : 1,
    json: {
      ok: a.ok, agentId: a.id, retired: a.retired,
      versions: a.versions.map(({ version, flakes, found, rebuilt, registry, ok, broken }) => ({ version, ok, flakes, found, rebuilt, registry, firstBroken: broken })),
    },
    lines,
  };
}

const COMMANDS = { status: [status, 0], vault: [vault, 1], check: [check, 4], verify: [verify, 1] };

/** Runs one command and returns the exit code. It never throws. */
export async function run(argv, { env, print, warn }) {
  const json = argv.includes('--json');
  try {
    let parsed;
    try {
      parsed = parseArgs({
        args: argv, allowPositionals: true,
        options: { json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' }, version: { type: 'boolean' }, asset: { type: 'string' } },
      });
    } catch {
      throw new SleetError('One of the options is not known or lacks its value. Run "sleet --help".');
    }
    const { values, positionals: [name, ...args] } = parsed;
    if (values.version) { print(VERSION); return 0; }
    if (values.help || name === 'help' || !name) { print(HELP); return values.help || name ? 0 : 1; }
    if (!Object.hasOwn(COMMANDS, name)) throw new SleetError('There is no such command. Run "sleet --help".');
    const [command, wanted] = COMMANDS[name];
    if (args.length !== wanted) throw new SleetError(`"sleet ${name}" takes ${wanted || 'no'} ${wanted === 1 ? 'value' : 'values'} after it. Run "sleet --help".`);
    if (values.asset !== undefined && name !== 'check') throw new SleetError('--asset only goes with "sleet check".');
    const { code = 0, json: data, lines } = await command(connect(env), args, values);
    print(json ? JSON.stringify(data, (_, v) => (typeof v === 'bigint' ? String(v) : v), 2) : lines.join('\n'));
    return code;
  } catch (error) {
    if (json) print(JSON.stringify({ error: explain(error) }));
    else warn(explain(error));
    return 1;
  }
}
