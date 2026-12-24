// The paper run: practice calls at real prices, with no wallet, no gas and no money.
// Plain functions that take `sql`, so the tests can run them against a real Postgres.
import { createHash, randomBytes } from 'node:crypto';
import { parseUnits } from 'viem';
import { z } from 'zod';
import { phaseAt } from '../market/clock.js';
import { CALLS_AN_HOUR, KEY, LEAST_ORDER, MAX_AGENTS, SIZES } from '../paper.js';
import { takeHit } from './auth.js';
import { SYMBOLS } from './prices.js';
import { createSource, HOUR, missing, scoreVersion } from './scores.js';

const WINDOW = 30 * 24 * HOUR;
const FRESH = 60_000; // an older price is not the price of this call
const SHOWN = 20;

// the database counts characters, so the same is counted here; control characters are refused
const Label = z.string().trim().refine((v) => [...v].length >= 1 && [...v].length <= 48 && !/\p{C}/u.test(v));
export const NewAgent = z.strictObject({ name: Label, model: Label });
export const AgentId = z.strictObject({ id: z.uuid().transform((v) => v.toLowerCase()) });
export const Call = z.strictObject({ symbol: z.enum(SYMBOLS), weightBps: z.number().int().min(0).max(10_000) });
export const CallKey = z.string().regex(/^[\x21-\x7e]{8,80}$/);

const sha256 = (v) => createHash('sha256').update(v).digest('hex');
const newKey = () => `sleet_paper_${randomBytes(32).toString('base64url')}`;

/** The three places a wallet has. The id is fixed by the place, so two requests at once cannot make a fourth. */
function placeId(owner, place) {
  const h = sha256(`paper:${owner}:${place}`);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** { id, key }, the only time the key is known. Null when the wallet has three already. */
export async function createAgent(sql, owner, { name, model }) {
  const key = newKey();
  for (let place = 0; place < MAX_AGENTS; place++) {
    const [made] = await sql`
      INSERT INTO sleet.paper_agents (id, name, model, key_hash, owner)
      VALUES (${placeId(owner, place)}, ${name}, ${model}, ${sha256(key)}, ${owner})
      ON CONFLICT (id) DO NOTHING RETURNING id::text AS id`;
    if (made) return { id: made.id, key };
  }
  return null;
}

/** False when this wallet has no such agent with a working key. */
export async function revokeKey(sql, owner, id) {
  const rows = await sql`
    UPDATE sleet.paper_agents SET revoked_at = now()
    WHERE id = ${id} AND owner = ${owner} AND revoked_at IS NULL RETURNING id`;
  return rows.length === 1;
}

/** Replaces the key and keeps the record. The old key stops at once. Null when it is not this wallet's agent. */
export async function replaceKey(sql, owner, id) {
  const key = newKey();
  const rows = await sql`
    UPDATE sleet.paper_agents SET key_hash = ${sha256(key)}, revoked_at = NULL
    WHERE id = ${id} AND owner = ${owner} RETURNING id::text AS id`;
  return rows.length ? { id: rows[0].id, key } : null;
}

/** The agent a key belongs to, or null. */
export async function agentOf(sql, header) {
  const key = header?.match(/^Bearer (\S+)$/)?.[1];
  if (!key || !KEY.test(key)) return null;
  const [agent] = await sql`SELECT id::text AS id FROM sleet.paper_agents WHERE key_hash = ${sha256(key)} AND revoked_at IS NULL`;
  return agent?.id ?? null;
}

const readCall = async (sql, agent, callKey) => {
  const [c] = await sql`
    SELECT id::text AS id, symbol, weight_bps, price_e8::text AS price, phase, extract(epoch FROM at)::float8 AS at
    FROM sleet.paper_calls WHERE paper_agent = ${agent} AND idempotency_key = ${callKey}`;
  return c ? { paper: true, id: c.id, symbol: c.symbol, weightBps: c.weight_bps, priceE8: c.price, phase: c.phase, at: new Date(c.at * 1000).toISOString() } : null;
};

/**
 * Stores one call. The price and the time are ours; the caller sends neither.
 * Returns { call, repeated } or { error }. A repeated key gets the first result and does not count as a new call.
 */
export async function takeCall(sql, agent, callKey, { symbol, weightBps }, { getPrices, now = Date.now }) {
  const before = await readCall(sql, agent, callKey);
  if (before) return { call: before, repeated: true };
  if (!(await takeHit(sql, `paper-key:${agent}`, CALLS_AN_HOUR, 3600))) return { error: 'slow_down' };
  const list = await getPrices();
  const at = now();
  const found = list.prices.find((p) => p.symbol === symbol);
  if (!found || at - list.at > FRESH) return { error: 'no_price' };
  const made = await sql`
    INSERT INTO sleet.paper_calls (paper_agent, idempotency_key, symbol, weight_bps, price_e8, phase, at)
    VALUES (${agent}, ${callKey}, ${symbol}, ${weightBps}, ${String(parseUnits(found.price, 8))}, ${phaseAt(Math.floor(at / 1000)).phase}, ${new Date(at).toISOString()})
    ON CONFLICT (paper_agent, idempotency_key) DO NOTHING RETURNING id`;
  return { call: await readCall(sql, agent, callKey), repeated: made.length === 0 };
}

// ---- the record

/** The same replay as the chain record, once for each follower. Null before the first full hour. */
export function scorePaper({ calls, prices, to }) {
  const flakes = calls.map((c, idx) => ({ idx, at: c.at, symbol: c.symbol, weightBps: c.weightBps, seen: Number(c.priceE8) / 1e8 }));
  const runs = SIZES.map((start) => scoreVersion({ flakes, prices, to, follower: { start, least: LEAST_ORDER } }));
  if (!runs[0]) return null;
  const { days, workings, indexBps } = runs[0];
  return {
    days, indexBps, needs: missing({ days, priced: workings.priced }),
    hours: workings.hours.map(([at, value], i) => [at, value, runs[1].workings.hours[i][1]]),
    followers: runs.map((r, i) => ({
      start: SIZES[i], netBps: r.netBps, worstBps: r.worstBps, score: r.score,
      skipped: r.workings.changes.filter((c) => c.skipped).length,
    })),
  };
}

/** Hourly closes, asked for once an hour and symbol and shared by every visitor. */
export function createHours(source = createSource()) {
  let hour = 0;
  let kept = new Map();
  return (symbol, to) => {
    if (hour !== to) { hour = to; kept = new Map(); }
    if (!kept.has(symbol)) {
      const asked = source.hours(symbol, to - WINDOW, to);
      const mine = kept;
      asked.catch(() => mine.delete(symbol));
      kept.set(symbol, asked);
    }
    return kept.get(symbol);
  };
}
const sharedHours = createHours();

/** Every agent of one wallet with its record. `record` is 'no_price' when the hourly prices did not come. */
export async function listPaper(sql, owner, { hours = sharedHours, now = Date.now } = {}) {
  const agents = await sql`
    SELECT id::text AS id, name, model, revoked_at IS NOT NULL AS revoked, extract(epoch FROM created_at)::float8 AS created
    FROM sleet.paper_agents WHERE owner = ${owner} ORDER BY created_at, id`;
  const to = Math.floor(now() / 1000 / HOUR) * HOUR;
  return Promise.all(agents.map(async (agent) => {
    const calls = (await sql`
      SELECT symbol, weight_bps, price_e8::text AS price, extract(epoch FROM at)::float8 AS at
      FROM sleet.paper_calls WHERE paper_agent = ${agent.id} ORDER BY at, id`)
      .map((c) => ({ symbol: c.symbol, weightBps: c.weight_bps, priceE8: c.price, at: c.at }));
    let record = null;
    if (calls.some((c) => c.at < to)) {
      try {
        const names = [...new Set(['SP500', ...calls.map((c) => c.symbol)])];
        record = scorePaper({ calls, to, prices: Object.fromEntries(await Promise.all(names.map(async (s) => [s, await hours(s, to)]))) });
      } catch (error) {
        console.error('[paper]', error.name);
        record = 'no_price';
      }
    }
    return { ...agent, count: calls.length, calls: calls.slice(-SHOWN).reverse(), record };
  }));
}
