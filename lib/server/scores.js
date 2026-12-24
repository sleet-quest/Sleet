// Prices and scores for agents. The top half is pure, so anyone can work an example by hand.
// A score is a ratio of prices, so plain numbers are used here; no money is moved by any of it.
import { parseUnits } from 'viem';
import { z } from 'zod';

export const HOUR = 3600;
const DAY = 86_400;
const WINDOW = 30 * DAY;
export const COST = 0.001; // of the amount moved
const FULL = 10_000;
export const NEED = { days: 7, flakes: 5 };
const INDEX = 'SP500';

const hourOf = (t) => Math.floor(t / HOUR) * HOUR;
const hourAfter = (t) => Math.ceil(t / HOUR) * HOUR;
const round = (v, places) => Number(v.toFixed(places));

/**
 * Replays one version of an agent, starting from 1.
 * flakes: [{ idx, at, symbol, weightBps, seen }], `at` in seconds, `seen` the price we found or null.
 * prices: { NVDA: { [hour]: price } }, the price at the end of each hour. to: the last full hour.
 *
 * Shares are held steady between flakes. A flake changes one symbol's share at the found price and costs
 * 0.10% of the amount moved. Shares set before the 30 days began are carried in at no cost.
 * Returns null when nothing was logged before `to`.
 *
 * `follower` is somebody who copies the agent with a small sum: { start: 100, least: 1 } begins with $100 and
 * cannot place an order under $1. An order that is too small is skipped, and the old share stays.
 */
export function scoreVersion({ flakes, prices, to, follower = null }) {
  const logged = flakes.filter((f) => f.at < to).sort((a, b) => a.at - b.at || a.idx - b.idx);
  if (!logged.length) return null;
  const priced = logged.filter((f) => f.seen !== null);
  const from = Math.max(hourOf(logged[0].at), to - WINDOW);
  const shares = {}; // basis points
  const last = {}; // the price each share was last valued at
  const hours = [];
  const changes = [];
  let value = 1;
  let peak = 1;
  let worst = 0;
  const look = () => {
    peak = Math.max(peak, value);
    worst = Math.max(worst, 1 - value / peak);
  };
  const setShare = ({ symbol, weightBps }) => {
    const before = shares[symbol] ?? 0;
    const others = Object.values(shares).reduce((sum, v) => sum + v, 0) - before;
    const share = Math.min(weightBps, FULL - others);
    const order = (Math.abs(share - before) / FULL) * value * (follower?.start ?? 0);
    if (follower && share !== before && order < follower.least) return { before, share: before, skipped: true };
    if (share) shares[symbol] = share;
    else delete shares[symbol];
    return { before, share };
  };
  const revalue = (symbol, price) => {
    const change = last[symbol] ? (shares[symbol] / FULL) * (price / last[symbol] - 1) : 0;
    last[symbol] = price;
    return change;
  };

  let next = 0;
  for (; next < priced.length && priced[next].at < from; next++) setShare(priced[next]);
  for (const symbol of Object.keys(shares)) last[symbol] = prices[symbol]?.[from];

  const base = prices[INDEX]?.[from];
  let index = base ? 1 : null;
  const note = (at) => hours.push([at, round(value, 8), index === null ? null : round(index, 8),
    Object.fromEntries(Object.entries(shares).map(([symbol, share]) => [symbol, [share, last[symbol] ?? null]]))]);
  note(from);

  for (let end = from + HOUR; end <= to; end += HOUR) {
    for (; next < priced.length && priced[next].at < end; next++) {
      const f = priced[next];
      if (shares[f.symbol]) value *= 1 + revalue(f.symbol, f.seen);
      last[f.symbol] = f.seen;
      const { before, share, skipped } = setShare(f);
      const cost = (Math.abs(share - before) / FULL) * value * COST;
      value -= cost;
      look();
      changes.push({ idx: f.idx, at: f.at, symbol: f.symbol, wanted: f.weightBps, share, price: f.seen, cost: round(cost, 8), value: round(value, 8), ...(skipped && { skipped }) });
    }
    // an hour without a price keeps the old one, and the next price brings the whole move
    let move = 0;
    for (const symbol of Object.keys(shares)) {
      const price = prices[symbol]?.[end];
      if (price) move += revalue(symbol, price);
    }
    value *= 1 + move;
    look();
    if (base && prices[INDEX][end]) index = prices[INDEX][end] / base;
    note(end);
  }

  const days = (to - logged[0].at) / DAY;
  const net = value - 1;
  const enough = days >= NEED.days && priced.length >= NEED.flakes;
  return {
    netBps: Math.round(net * FULL),
    worstBps: Math.round(worst * FULL),
    indexBps: index === null ? null : Math.round((index - 1) * FULL),
    score: enough ? round(net / Math.max(worst, 0.01), 4) : null,
    flakes: logged.length,
    days: Math.floor(days * 100) / 100,
    workings: { from, to, priced: priced.length, waiting: logged.length - priced.length, hours, changes },
  };
}

/** What a version still needs before it gets a score, or null. */
export function missing({ days, priced }) {
  const need = { days: Math.max(0, Math.ceil(NEED.days - days)), flakes: Math.max(0, NEED.flakes - priced) };
  return need.days || need.flakes ? need : null;
}

/** True when the declared price is more than 1.5% away from the one we found. Both in 1e-8, as bigint. */
export const isFar = (declared, seen) => {
  const gap = declared > seen ? declared - seen : seen - declared;
  return gap * 1000n > seen * 15n;
};

const SIZES = [['1m', 60], ['15m', 900], ['1h', HOUR]];

/**
 * The close of the candle that holds this moment: 1m, else 15m, else 1h. A candle that is still open
 * is never used, so nobody can log a call at a price that has already moved.
 * `candle(symbol, size, start)` gives the close as text, or null when there is none.
 */
export async function findPrice({ symbol, at }, candle, now) {
  for (const [size, seconds] of SIZES) {
    const start = Math.floor(at / seconds) * seconds;
    if (start + seconds > now) return null;
    const close = await candle(symbol, size, start);
    if (close) return { seenE8: parseUnits(close, 8), candle: size };
  }
  return null;
}

// ---- Hyperliquid

const price = z.string().regex(/^\d{1,9}(\.\d{1,12})?$/).refine((v) => Number(v) > 0);
const candles = z.array(z.object({ t: z.number().int(), c: price }));
const universe = z.tuple([z.object({ universe: z.array(z.object({ name: z.string() })) })]).rest(z.unknown());

/** `fetch` is passed in so the tests need no network. */
export function createSource(fetch = globalThis.fetch) {
  const ask = async (body) => {
    const reply = await fetch('https://api.hyperliquid.xyz/info', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(5000), cache: 'no-store',
    });
    if (!reply.ok) throw new Error(`Hyperliquid answered ${reply.status}`);
    return reply.json();
  };
  const read = async (symbol, interval, from, to) => candles.parse(await ask({
    type: 'candleSnapshot', req: { coin: `xyz:${symbol}`, interval, startTime: from * 1000, endTime: to * 1000 - 1 },
  }));
  return {
    /** The symbols it has. Asking for any other gives an error instead of an empty list. */
    symbols: async () => universe.parse(await ask({ type: 'metaAndAssetCtxs', dex: 'xyz' }))[0].universe.map((u) => u.name.replace(/^xyz:/, '')),
    candle: async (symbol, size, start) => (await read(symbol, size, start, start + 60)).find((c) => c.t === start * 1000)?.c ?? null,
    /** { [end of the hour]: close } */
    hours: async (symbol, from, to) => Object.fromEntries((await read(symbol, '1h', from - HOUR, to)).map((c) => [c.t / 1000 + HOUR, Number(c.c)])),
  };
}

// ---- the database side

async function markFlakes({ sql, source, symbols, until, now }) {
  const rows = await sql`
    SELECT f.agent_id::text AS agent, f.version, f.idx::text AS idx, f.symbol, extract(epoch FROM f.at)::float8 AS at
    FROM sleet.flakes f LEFT JOIN sleet.flake_marks m USING (agent_id, version, idx)
    WHERE m.idx IS NULL AND f.at > now() - interval '200 days'
      AND f.symbol IN (SELECT jsonb_array_elements_text(${JSON.stringify(symbols)}::jsonb))
    ORDER BY f.at DESC LIMIT 60`;
  let marked = 0;
  for (const f of rows) {
    if (now() >= until) break;
    const found = await findPrice(f, source.candle, now() / 1000);
    if (!found) continue;
    await sql`
      INSERT INTO sleet.flake_marks (agent_id, version, idx, seen_e8, source, candle)
      VALUES (${f.agent}, ${f.version}, ${f.idx}, ${String(found.seenE8)}, 'Hyperliquid', ${found.candle}) ON CONFLICT DO NOTHING`;
    marked += 1;
  }
  return marked;
}

/** Finds missing prices, then works out every version that has a new hour or a new price. */
export async function updateScores({ sql, source = createSource(), now = Date.now, until = now() + 10_000 }) {
  const [any] = await sql`SELECT 1 AS yes FROM sleet.flakes LIMIT 1`;
  if (!any) return { marked: 0, scored: 0 };
  const symbols = await source.symbols();
  const marked = await markFlakes({ sql, source, symbols, until, now });

  const thisHour = hourOf(now() / 1000);
  const hourText = new Date(thisHour * 1000).toISOString();
  // A version ends when the next one starts. A retired agent is worked out once more and then stays as it is.
  const due = await sql`
    SELECT v.agent_id::text AS agent, v.version, a.retired, extract(epoch FROM n.at)::float8 AS next,
           (s.workings->>'to')::float8 AS was, COALESCE((s.workings->>'final')::boolean, false) AS final
    FROM sleet.agent_versions v
    JOIN sleet.agents a ON a.id = v.agent_id
    LEFT JOIN sleet.agent_versions n ON n.agent_id = v.agent_id AND n.version = v.version + 1
    LEFT JOIN sleet.scores s ON s.agent_id = v.agent_id AND s.version = v.version
    WHERE EXISTS (SELECT 1 FROM sleet.flakes f WHERE f.agent_id = v.agent_id AND f.version = v.version AND f.at < ${hourText}::timestamptz)
      AND (s.agent_id IS NULL
        OR (a.retired AND NOT COALESCE((s.workings->>'final')::boolean, false))
        OR (NOT a.retired AND s.computed_at < LEAST(${hourText}::timestamptz, n.at + interval '1 hour'))
        OR (s.workings->>'priced')::int < (
          SELECT count(*) FROM sleet.flakes f JOIN sleet.flake_marks m USING (agent_id, version, idx)
          WHERE f.agent_id = v.agent_id AND f.version = v.version AND f.at < ${hourText}::timestamptz))
    ORDER BY s.computed_at NULLS FIRST LIMIT 200`;

  const cache = new Map();
  const hours = (symbol, to) => {
    const key = `${symbol} ${to}`;
    if (!cache.has(key)) cache.set(key, symbols.includes(symbol) ? source.hours(symbol, to - WINDOW, to) : Promise.resolve({}));
    return cache.get(key);
  };
  let scored = 0;
  for (const v of due) {
    if (now() >= until) break;
    const flakes = (await sql`
      SELECT f.idx::float8 AS idx, extract(epoch FROM f.at)::float8 AS at, f.symbol, f.weight_bps, m.seen_e8::text AS seen
      FROM sleet.flakes f LEFT JOIN sleet.flake_marks m USING (agent_id, version, idx)
      WHERE f.agent_id = ${v.agent} AND f.version = ${v.version}`)
      .map((f) => ({ idx: f.idx, at: f.at, symbol: f.symbol, weightBps: f.weight_bps, seen: f.seen === null ? null : Number(f.seen) / 1e8 }));
    const to = v.final ? v.was : Math.min(thisHour, v.next ? hourAfter(v.next) : Infinity);
    const names = [...new Set([INDEX, ...flakes.filter((f) => f.seen !== null).map((f) => f.symbol)])];
    const prices = Object.fromEntries(await Promise.all(names.map(async (symbol) => [symbol, await hours(symbol, to)])));
    const r = scoreVersion({ flakes, prices, to });
    if (!r) continue;
    const workings = JSON.stringify({ ...r.workings, final: v.retired && flakes.every((f) => f.at < to) });
    await sql`
      INSERT INTO sleet.scores (agent_id, version, net_bps, worst_bps, index_bps, score, flakes, days, workings, computed_at)
      VALUES (${v.agent}, ${v.version}, ${r.netBps}, ${r.worstBps}, ${r.indexBps}, ${r.score}, ${r.flakes}, ${r.days}, ${workings}::jsonb, ${new Date(now()).toISOString()})
      ON CONFLICT (agent_id, version) DO UPDATE SET net_bps = EXCLUDED.net_bps, worst_bps = EXCLUDED.worst_bps, index_bps = EXCLUDED.index_bps,
        score = EXCLUDED.score, flakes = EXCLUDED.flakes, days = EXCLUDED.days, workings = EXCLUDED.workings, computed_at = EXCLUDED.computed_at`;
    scored += 1;
  }
  return { marked, scored };
}
