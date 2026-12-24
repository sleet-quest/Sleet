// A vault's own events, read from the chain. The public RPC takes at most 10,000,000 blocks in one
// request, and only when the request names one address and no list of topics.
import { getAddress, parseEventLogs } from 'viem';
import vaultAbi from '../../data/abi/SleetVault.json' with { type: 'json' };

const WIDEST = 10_000_000n;
const NARROWEST = 1_000n;
const RECENT = 2_000n; // blocks read again each time, in case the newest ones changed

/** No answer, or a busy server. Asking for fewer blocks does not help then, it only asks more often. */
export const isOutage = ({ name, status }) => name === 'TimeoutError' || (name === 'HttpRequestError' && (!status || status === 429 || status >= 500));

/** Every event of one vault from block `from` to `to`, oldest first. */
export async function scan({ client, address, from, to }) {
  const logs = [];
  let start = from;
  let span = to - from + 1n < WIDEST ? to - from + 1n : WIDEST;
  while (start <= to) {
    const end = start + span - 1n < to ? start + span - 1n : to;
    try {
      logs.push(...await client.getLogs({ address, fromBlock: start, toBlock: end }));
      start = end + 1n;
    } catch (error) {
      if (isOutage(error)) throw error;
      span /= 2n; // the RPC may refuse a range that is too wide or holds too much
      if (span < NARROWEST) throw error;
    }
  }
  return parseEventLogs({ abi: vaultAbi, logs }).map(({ eventName, args, blockNumber, logIndex, transactionHash }) => ({
    name: eventName, args, block: blockNumber, index: logIndex, tx: transactionHash,
  }));
}

/** `known` is an earlier answer { to, events }. Only what is new since then is read. */
export async function extend({ client, address, start, known }) {
  const to = await client.getBlockNumber({ cacheTime: 0 });
  // two servers behind one RPC can be a few blocks apart
  if (known && to < known.to) return known;
  const from = known && known.to - RECENT > start ? known.to - RECENT : start;
  const fresh = await scan({ client, address, from, to });
  return { to, events: [...(known?.events ?? []).filter((e) => e.block < from), ...fresh] };
}

const pack = (_, v) => (typeof v === 'bigint' ? { n: String(v) } : v);
const unpack = (_, v) => (v && typeof v === 'object' && typeof v.n === 'string' && Object.keys(v).length === 1 ? BigInt(v.n) : v);
export const packHistory = (history) => JSON.stringify(history, pack);
export function unpackHistory(text) {
  try {
    const history = JSON.parse(text, unpack);
    return typeof history?.to === 'bigint' && Array.isArray(history.events) ? history : null;
  } catch {
    return null;
  }
}

/**
 * Who has been given limits or addresses: [{ agent, assets, recipients, revoked }], in order of appearance.
 * Revoking voids both, so what came before it is dropped. The chain has the last word on each of them.
 */
export function agentsFrom(events) {
  const found = new Map();
  const of = (agent) => {
    const key = getAddress(agent);
    if (!found.has(key)) found.set(key, { agent: key, assets: new Set(), recipients: new Set(), revoked: false });
    return found.get(key);
  };
  for (const { name, args } of events) {
    if (name === 'PolicySet') {
      const a = of(args.agent);
      a.assets.add(getAddress(args.asset));
      a.revoked = false;
    } else if (name === 'RecipientSet') {
      of(args.agent).recipients[args.allowed ? 'add' : 'delete'](getAddress(args.recipient));
    } else if (name === 'AgentRevoked') {
      const a = of(args.agent);
      a.assets.clear();
      a.recipients.clear();
      a.revoked = true;
    }
  }
  return [...found.values()].map((a) => ({ ...a, assets: [...a.assets], recipients: [...a.recipients] }));
}

/** Every token the vault's events mention, without ETH. */
export const tokensFrom = (events) =>
  [...new Set(events.map((e) => e.args.asset).filter((a) => a && !/^0x0{40}$/.test(a)).map((a) => getAddress(a)))];
