// Everything sleet-cli and sleet-mcp read from the chain. Nothing in here can sign or send.
// packages/mcp/src/core.js is an exact copy of this file; tests/packages.test.mjs in the repo checks that,
// and that the rules and ABIs below agree with the site's and the contracts'.
import {
  BaseError, createPublicClient, encodeAbiParameters, erc20Abi, getAddress, hexToString, http, isAddress, keccak256,
  parseAbi, parseAbiParameters, parseEventLogs, parseUnits, zeroAddress, zeroHash,
} from 'viem';

export const DEFAULTS = {
  SLEET_RPC_URL: 'https://rpc.mainnet.chain.robinhood.com',
  SLEET_CLOCK_ADDRESS: '0x41002cf6189e348394948fAf10b1ab472fbC81ff',
  SLEET_REGISTRY_ADDRESS: '0x613BA02a83f67FB47Ba8B7599368b4809B877753',
  SLEET_FACTORY_ADDRESS: '0x02a95344916a75c3822A6e2618d081f4495EE6Dd',
  SLEET_START_BLOCK: '145101433',
};

export const clockAbi = parseAbi([
  'function phaseAt(uint256 t) view returns (uint8 p, uint40 lastClose, uint40 nextBell)',
]);
export const factoryAbi = parseAbi(['function isVault(address) view returns (bool)']);
export const vaultAbi = parseAbi([
  'struct Policy { uint128 perSpend; uint128 perDay; uint128 lifetime; uint128 spentToday; uint128 spentTotal; uint40 expiry; uint32 day; uint16 frostBps; uint16 deepBps; bool set; }',
  'function owner() view returns (address)',
  'function frozen() view returns (bool)',
  'function ethCap() view returns (uint256)',
  'function agentFrozen(address) view returns (bool)',
  'function available(address agent, address asset) view returns (uint256 amount, uint8 ph)',
  'function check(address agent, address asset, address to, uint256 amount) view returns (uint8)',
  'function policyOf(address agent, address asset) view returns (Policy)',
  'function isRecipient(address agent, address to) view returns (bool)',
  'event PolicySet(address indexed agent, address indexed asset, uint128 perSpend, uint128 perDay, uint128 lifetime, uint40 expiry, uint16 frostBps, uint16 deepBps)',
  'event RecipientSet(address indexed agent, address indexed recipient, bool allowed)',
  'event AgentRevoked(address indexed agent, uint256 newEpoch)',
]);
export const registryAbi = parseAbi([
  'struct Agent { address builder; address operator; uint32 version; uint40 registeredAt; bool retired; string name; }',
  'function agentCount() view returns (uint256)',
  'function agent(uint256 agentId) view returns (Agent)',
  'function snowpack(uint256, uint32) view returns (bytes32)',
  'function flakeCount(uint256, uint32) view returns (uint256)',
  'event AgentVersion(uint256 indexed agentId, uint32 indexed version, string model, bytes32 promptFingerprint, string uri)',
  'event Flake(uint256 indexed agentId, uint32 indexed version, uint256 index, bytes32 symbol, uint16 weightBps, uint128 priceE8, bytes32 reasonHash, uint40 at, bytes32 pack)',
]);

export const PHASES = ['thaw', 'frost', 'deep freeze'];

/** Same order as SleetVault.Verdict. */
export const VERDICTS = [
  ['ok', 'This spend would go through.'],
  ['vault_frozen', 'The owner has frozen this vault.'],
  ['agent_frozen', 'The owner has frozen this agent.'],
  ['no_policy', 'This agent has no limit for this asset.'],
  ['expired', 'The agent’s permission has expired.'],
  ['recipient_not_allowed', 'This address is not on the agent’s list.'],
  ['zero_amount', 'Enter an amount above zero.'],
  ['over_spend_limit', 'This is more than one spend may be right now.'],
  ['over_day_limit', 'This would pass today’s limit.'],
  ['over_lifetime_limit', 'This would pass the total limit.'],
  ['low_balance', 'The vault does not hold enough.'],
];

/** An error whose words are ours, so they are safe to show. It never repeats what was typed: that could be a key. */
export class SleetError extends Error {}

function namesIn(error) {
  const names = [];
  if (error instanceof BaseError) error.walk((e) => { names.push(e.name); return false; });
  return names;
}

/** Any error as one plain sentence. Text from the network is never passed on. */
export function explain(error) {
  if (error instanceof SleetError) return error.message;
  const names = namesIn(error);
  if (names.includes('ContractFunctionZeroDataError')) return 'There is no Sleet contract at this address on the chain that answered. Check the SLEET_ settings.';
  if (names.some((n) => /^(HttpRequest|Timeout|RpcRequest|LimitExceededRpc|InternalRpc|InvalidParamsRpc)Error$/.test(n))) {
    return 'The chain did not answer as expected. Nothing was read. Try again in a moment.';
  }
  return 'Something went wrong while reading the chain. Try again in a moment.';
}

// ---- what goes in

/** A checksummed address. A mixed-case address with a wrong checksum is a typing error. */
export function readAddress(text, what) {
  const value = String(text ?? '').trim();
  const hex = value.slice(2);
  const plain = hex === hex.toLowerCase() || hex === hex.toUpperCase();
  if (!isAddress(value, { strict: false }) || !(plain || isAddress(value))) {
    throw new SleetError(`The ${what} is not a full address. Copy it again: 0x and 40 characters.`);
  }
  return getAddress(value.toLowerCase());
}

export function readAgentId(text) {
  if (!/^[1-9]\d{0,17}$/.test(String(text ?? ''))) throw new SleetError('The agent number must be a whole number from 1 up.');
  return BigInt(text);
}

/** Text to the smallest unit. More decimals than the asset has are refused, not rounded. */
export function readAmount(text, decimals) {
  const match = /^(\d{1,60})(?:\.(\d+))?$/.exec(String(text ?? '').trim());
  if (!match) throw new SleetError('The amount must be a plain number, like 0.01.');
  if ((match[2]?.length ?? 0) > decimals) throw new SleetError(`The amount has too many decimals. This asset has ${decimals}.`);
  const units = parseUnits(match[0], decimals);
  if (units >= 2n ** 256n) throw new SleetError('The amount is too large.');
  return units;
}

/** Text somebody else wrote on the chain: no line breaks or invisible marks, and short. */
export const cleanText = (text, most = 200) =>
  [...(typeof text === 'string' ? text : '').replace(/[\p{C}\p{Z}]+/gu, ' ').trim()].slice(0, most).join('');

/** The client and the addresses. Every value can be set with a SLEET_ variable. */
export function connect(env = {}) {
  const of = (name) => env[name]?.trim() || DEFAULTS[name];
  const address = (name) => {
    if (!isAddress(of(name), { strict: false })) throw new SleetError(`${name} is not an address.`);
    return getAddress(of(name));
  };
  if (!/^https?:\/\//.test(of('SLEET_RPC_URL'))) throw new SleetError('SLEET_RPC_URL must start with http:// or https://.');
  if (!/^\d{1,15}$/.test(of('SLEET_START_BLOCK'))) throw new SleetError('SLEET_START_BLOCK must be a whole number.');
  return {
    client: createPublicClient({ transport: http(of('SLEET_RPC_URL'), { batch: { batchSize: 100 }, timeout: 10_000, retryCount: 2 }) }),
    clock: address('SLEET_CLOCK_ADDRESS'),
    registry: address('SLEET_REGISTRY_ADDRESS'),
    factory: address('SLEET_FACTORY_ADDRESS'),
    startBlock: BigInt(of('SLEET_START_BLOCK')),
  };
}

// ---- reading

/** Every log of one contract. The public RPC takes at most 10,000,000 blocks at a time, and no list of topics. */
async function readLogs({ client, startBlock }, address, abi) {
  const head = await client.getBlockNumber({ cacheTime: 0 });
  const logs = [];
  let from = startBlock;
  let span = 10_000_000n;
  while (from <= head) {
    const to = from + span - 1n < head ? from + span - 1n : head;
    try {
      logs.push(...await client.getLogs({ address, fromBlock: from, toBlock: to }));
      from = to + 1n;
    } catch (error) {
      if (span < 2_000n || error?.name === 'TimeoutError') throw error;
      span /= 4n; // the RPC may refuse a range that holds too much
    }
  }
  return parseEventLogs({ abi, logs });
}

/** The phase at the newest block, with the bells in unix seconds. A bell is null when the calendar has none. */
export async function readPhase({ client, clock }) {
  const { timestamp } = await client.getBlock();
  const [phase, lastClose, nextBell] = await client.readContract({ address: clock, abi: clockAbi, functionName: 'phaseAt', args: [timestamp] });
  return { phase, name: PHASES[phase], time: Number(timestamp), lastClose: lastClose || null, nextBell: nextBell || null };
}

async function mustBeVault({ client, factory }, address) {
  if (!await client.readContract({ address: factory, abi: factoryAbi, functionName: 'isVault', args: [address] })) {
    throw new SleetError('This address is not a Sleet vault. The factory does not know it.');
  }
}

/** Symbol and decimals of an asset. A token may lack either; then the value is null. */
async function readAsset({ client }, asset) {
  if (asset === zeroAddress) return { asset, symbol: 'ETH', decimals: 18, native: true };
  const ask = (functionName) => client.readContract({ address: asset, abi: erc20Abi, functionName }).catch((error) => {
    // the token itself said no, or sent something else; anything other than that is the RPC's trouble
    if (namesIn(error).some((n) => /^(ContractFunction(Reverted|ZeroData)|AbiDecoding\w*|PositionOutOfBounds|InvalidBytesBoolean)Error$/.test(n))) return null;
    throw error;
  });
  const [symbol, decimals] = await Promise.all([ask('symbol'), ask('decimals')]);
  return { asset, symbol, decimals, native: false };
}

/** Who has limits or addresses. Revoking voids both, so what came before it is dropped. */
export function agentsFrom(events) {
  const found = new Map();
  for (const { eventName, args } of events) {
    if (!['PolicySet', 'RecipientSet', 'AgentRevoked'].includes(eventName)) continue;
    const key = getAddress(args.agent);
    if (!found.has(key)) found.set(key, { agent: key, assets: new Set(), recipients: new Set() });
    const a = found.get(key);
    if (eventName === 'PolicySet') a.assets.add(getAddress(args.asset));
    else if (eventName === 'RecipientSet') a.recipients[args.allowed ? 'add' : 'delete'](getAddress(args.recipient));
    else { a.assets.clear(); a.recipients.clear(); }
  }
  return [...found.values()].map((a) => ({ agent: a.agent, assets: [...a.assets], recipients: [...a.recipients] }));
}

/** A vault with its agents and what each can spend now. The events say whom to ask about; the numbers are the chain's. */
export async function readVault(ctx, address) {
  await mustBeVault(ctx, address);
  const { client } = ctx;
  const ask = (functionName, args) => client.readContract({ address, abi: vaultAbi, functionName, args });
  const [owner, frozen, ethCap, balance, market, events] = await Promise.all([
    ask('owner'), ask('frozen'), ask('ethCap'), client.getBalance({ address }), readPhase(ctx), readLogs(ctx, address, vaultAbi),
  ]);
  const listed = agentsFrom(events);
  const names = [...new Set(listed.flatMap((a) => a.assets))];
  const assets = new Map(await Promise.all(names.map(async (asset) => [asset, await readAsset(ctx, asset)])));
  const agents = await Promise.all(listed.map(async (a) => ({
    agent: a.agent,
    frozen: await ask('agentFrozen', [a.agent]),
    limits: (await Promise.all(a.assets.map(async (asset) => {
      const [policy, [available]] = await Promise.all([ask('policyOf', [a.agent, asset]), ask('available', [a.agent, asset])]);
      return { ...assets.get(asset), available, policy, expired: market.time >= policy.expiry };
    }))).filter((l) => l.policy.set),
    recipients: a.recipients,
  })));
  return { address, owner, frozen, ethCap, balance, market, agents };
}

/** The vault's own answer to one spend. `asset` is ETH unless a token address is given. */
export async function checkSpend(ctx, { vault, agent, to, amount, asset = zeroAddress }) {
  await mustBeVault(ctx, vault);
  const { decimals, symbol, native } = await readAsset(ctx, asset);
  if (decimals === null) throw new SleetError('This token does not say how many decimals it has, so the amount cannot be read.');
  const units = readAmount(amount, decimals);
  const [verdict, market] = await Promise.all([
    ctx.client.readContract({ address: vault, abi: vaultAbi, functionName: 'check', args: [agent, asset, to, units] }),
    readPhase(ctx),
  ]);
  const [code, words] = VERDICTS[verdict] ?? ['unknown', 'The vault gave an answer this program does not know.'];
  return { vault, agent, to, asset, symbol, native, decimals, units, ok: verdict === 0, verdict: code, words, phase: market.name };
}

const PACK = parseAbiParameters('bytes32, uint256, uint32, uint256, bytes32, uint16, uint128, bytes32, uint40');

/** Packs flakes the way SleetRegistry.logFlake does. `broken` is the first index that is missing or does not fit, or null. */
export function replay(flakes) {
  const list = [...flakes].sort((a, b) => (a.index < b.index ? -1 : Number(a.index > b.index)));
  let pack = zeroHash;
  let broken = null;
  list.forEach((f, i) => {
    pack = keccak256(encodeAbiParameters(PACK, [pack, f.agentId, f.version, f.index, f.symbol, f.weightBps, f.priceE8, f.reasonHash, f.at]));
    if (broken === null && (f.index !== BigInt(i) || f.pack !== pack)) broken = i;
  });
  return { pack, count: list.length, broken };
}

/** Compares the events of one version with what the registry stores about it. */
export function judge(flakes, { count, snowpack }) {
  // a flake logged after `count` was read is not part of the comparison
  const mine = replay(flakes.filter((f) => f.index < count));
  const ok = mine.broken === null && BigInt(mine.count) === count && mine.pack === snowpack;
  return { flakes: count, found: mine.count, registry: snowpack, rebuilt: mine.pack, ok, broken: ok ? null : mine.broken ?? mine.count };
}

export const tickerOf = (bytes32) => {
  try {
    return hexToString(bytes32).replace(/\0+$/, '');
  } catch {
    return '';
  }
};

async function readRecord(ctx, id) {
  const { client, registry: address } = ctx;
  const ask = (functionName, args) => client.readContract({ address, abi: registryAbi, functionName, args });
  if (id > await ask('agentCount')) throw new SleetError('The registry has no agent with this number.');
  const agent = await ask('agent', [id]);
  // stored values first, events second, so the events are never the older of the two
  const stored = await Promise.all(Array.from({ length: agent.version }, async (_, i) => {
    const [count, snowpack] = await Promise.all([ask('flakeCount', [id, i + 1]), ask('snowpack', [id, i + 1])]);
    return { count, snowpack };
  }));
  const events = (await readLogs(ctx, address, registryAbi)).filter((e) => e.args.agentId === id);
  const flakes = events.filter((e) => e.eventName === 'Flake').map((e) => e.args);
  const versions = stored.map((s, i) => {
    const said = events.find((e) => e.eventName === 'AgentVersion' && e.args.version === i + 1)?.args;
    return {
      version: i + 1, model: said?.model ?? null, fingerprint: said?.promptFingerprint ?? null, uri: said?.uri ?? null,
      ...judge(flakes.filter((f) => f.version === i + 1), s),
    };
  });
  return { id, ...agent, versions, flakes, ok: versions.every((v) => v.ok) };
}

/** An agent's record, rebuilt from its events. A mismatch is read once more: servers behind one RPC can be a few blocks apart. */
export async function readAgent(ctx, id) {
  const first = await readRecord(ctx, id);
  if (first.ok) return first;
  await new Promise((done) => setTimeout(done, 1500));
  return readRecord(ctx, id);
}
