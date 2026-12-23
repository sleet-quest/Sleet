// The checks a visitor runs in their own browser. Each one returns { lines, ok }, where lines is
// the working as [label, value] and ok says whether both sides agree. Loaded only when asked for.
import { createPublicClient, http, zeroHash } from 'viem';
import { robinhood } from 'viem/chains';
import calendar from '../data/sessions.json' with { type: 'json' };
import { clock, registry, startBlock } from './contracts.js';
import { phaseAt } from './market/clock.js';
import { replay, symbolText } from './replay.js';

const RPC = process.env.NEXT_PUBLIC_RPC_URL || 'https://rpc.mainnet.chain.robinhood.com';
const HYPERLIQUID = 'https://api.hyperliquid.xyz/info';
const NAMES = ['thaw', 'frost', 'deep freeze'];
const WIDEST = 10_000_000n; // blocks the public RPC allows in one log request
const NARROWEST = 1_000n;

const connect = () => createPublicClient({ chain: robinhood, transport: http(RPC, { timeout: 15_000, retryCount: 1 }) });

export async function readClock({ client = connect(), at = clock } = {}) {
  const block = await client.getBlock();
  const ask = (functionName) => client.readContract({ ...at, functionName, blockNumber: block.number });
  const [phase, count] = await Promise.all([ask('phase'), ask('sessionCount')]);
  const here = phaseAt(Number(block.timestamp));
  return {
    ok: Number(phase) === here.phase && count === BigInt(calendar.opens.length),
    lines: [
      ['Block', `${block.number}, ${new Date(Number(block.timestamp) * 1000).toISOString()}`],
      ['phase() on chain', `${phase}, ${NAMES[phase]}`],
      ['phaseAt() here', `${here.phase}, ${NAMES[here.phase]}`],
      ['sessionCount() on chain', String(count)],
      ['Sessions in our calendar', String(calendar.opens.length)],
    ],
  };
}

/** Reads logs newest range last, halving a range the RPC refuses, until `wanted` events are found. */
export async function collectFlakes({ client, at, agentId, version, from, to, wanted, onProgress }) {
  const found = [];
  let start = from;
  let span = WIDEST;
  while (start <= to && found.length < wanted) {
    const end = start + span - 1n < to ? start + span - 1n : to;
    try {
      const logs = await client.getContractEvents({
        ...at, eventName: 'Flake', args: { agentId, version }, fromBlock: start, toBlock: end, strict: true,
      });
      found.push(...logs.map((log) => log.args));
      start = end + 1n;
      onProgress?.(`Read to block ${end} of ${to}, ${found.length} of ${wanted} flakes`);
    } catch (error) {
      span /= 2n;
      if (span < NARROWEST) throw error;
    }
  }
  return found;
}

export async function replayRecord({ agentId, version, onProgress, client = connect(), at = registry, from = startBlock }) {
  const to = await client.getBlockNumber();
  const ask = (functionName) => client.readContract({ ...at, functionName, args: [agentId, version], blockNumber: to });
  const [pack, count] = await Promise.all([ask('snowpack'), ask('flakeCount')]);
  if (count === 0n) {
    return { ok: null, lines: [['snowpack() on chain', zeroHash], ['Flakes', '0. This agent version has no record to replay yet.']] };
  }
  const flakes = await collectFlakes({ client, at, agentId, version, from, to, wanted: Number(count), onProgress });
  const mine = replay(flakes);
  const last = flakes.at(-1);
  return {
    ok: mine.pack === pack && BigInt(mine.count) === count && mine.broken === null,
    lines: [
      ['Blocks searched', `${from} to ${to}`],
      ['Flake events found', `${mine.count} of ${count}`],
      ...(last ? [['Last flake', `${symbolText(last.symbol)}, ${last.weightBps / 100}% of the portfolio`]] : []),
      ['Rebuilt here', mine.pack],
      ['snowpack() on chain', pack],
      ...(mine.broken === null ? [] : [['First flake that does not fit', String(mine.broken)]]),
    ],
  };
}

/** Difference of two decimal strings in percent, as text. */
export const difference = (ours, theirs) => {
  const d = (Number(ours) / Number(theirs) - 1) * 100;
  return `${d < -0.0005 ? '−' : ''}${Math.abs(d).toFixed(3)}%`;
};

export async function comparePrices({ fetch = globalThis.fetch } = {}) {
  const read = async (url, options) => {
    const reply = await fetch(url, { ...options, signal: AbortSignal.timeout(12_000) });
    if (!reply.ok) throw new Error(`${reply.status}`);
    return reply.json();
  };
  const [ours, [{ universe }, list]] = await Promise.all([
    read('/api/prices'),
    read(HYPERLIQUID, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'metaAndAssetCtxs', dex: 'xyz' }),
    }),
  ]);
  if (!ours.prices.length) return { ok: null, lines: [['Our prices', 'Not available right now, so there is nothing to compare.']] };
  const rows = ours.prices.map(({ symbol, price }) => {
    const theirs = Number(list[universe.findIndex((u) => u.name === `xyz:${symbol}`)]?.markPx);
    return theirs > 0 ? [symbol, price, theirs.toFixed(2), difference(price, theirs)] : [symbol, price, 'not listed', 'none'];
  });
  return { ok: null, head: ['Symbol', 'Ours', 'Hyperliquid', 'Difference'], rows, age: Math.max(0, Math.round((Date.now() - ours.at) / 1000)) };
}
