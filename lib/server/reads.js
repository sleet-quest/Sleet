// What the site and its API read from Postgres. Plain functions that take `sql`.
import { z } from 'zod';
import { isFar, missing } from './scores.js';

export const PAGE = 50;
export const Id = z.string().regex(/^[1-9]\d{0,17}$/);
export const Version = z.coerce.string().regex(/^[1-9]\d{0,8}$/).transform(Number);
export const PageNumber = z.string().regex(/^\d{1,4}$/).transform(Number);
export const Before = z.string().regex(/^\d{1,18}-\d{1,9}$/);
export const Address = z.string().regex(/^0x[0-9a-fA-F]{40}$/).transform((v) => v.toLowerCase());

const cut = (rows) => ({ rows: rows.slice(0, PAGE), more: rows.length > PAGE });
const before = (text) => (text ?? `${10n ** 18n}-0`).split('-');

/** Numbers stay null until there is a score; `needs` says what is missing for one. */
function record(r) {
  const days = Number(r.days ?? 0);
  const priced = Number(r.priced ?? 0);
  const has = r.score !== null && r.score !== undefined;
  return {
    days: Math.floor(days * 10) / 10, flakes: Number(r.flakes ?? 0), waiting: Number(r.waiting ?? 0),
    netBps: has ? r.net_bps : null, worstBps: has ? r.worst_bps : null, indexBps: has ? r.index_bps : null,
    score: has ? Number(r.score) : null, needs: has ? null : missing({ days, priced }),
  };
}

/** The current version of each agent, best score first. Without `all`, only agents that have logged something. */
export async function listAgents(sql, { page = 0, all = false } = {}) {
  const { rows, more } = cut(await sql`
    SELECT a.id::text AS id, a.name, a.version, a.retired, c.flakes::int AS flakes,
           CASE WHEN a.retired AND s.days IS NOT NULL THEN s.days::float8 ELSE extract(epoch FROM now() - c.first)::float8 / 86400 END AS days,
           s.net_bps, s.worst_bps, s.index_bps, s.score::float8 AS score, (s.workings->>'priced')::int AS priced, (s.workings->>'waiting')::int AS waiting
    FROM sleet.agents a
    LEFT JOIN sleet.scores s ON s.agent_id = a.id AND s.version = a.version
    CROSS JOIN LATERAL (SELECT count(*) AS flakes, min(at) AS first FROM sleet.flakes f WHERE f.agent_id = a.id AND f.version = a.version) c
    WHERE ${all}::boolean OR EXISTS (SELECT 1 FROM sleet.flakes f WHERE f.agent_id = a.id)
    ORDER BY s.score DESC NULLS LAST, a.id LIMIT ${PAGE + 1} OFFSET ${page * PAGE}`);
  return { agents: rows.map((r) => ({ id: r.id, name: r.name, version: r.version, retired: r.retired, ...record(r) })), next: more ? page + 1 : null };
}

/** One agent with every version, and the hourly working of one of them. Null when there is no such agent or version. */
export async function getAgent(sql, id, version) {
  const [agent] = await sql`
    SELECT id::text AS id, builder, operator, name, version, retired, extract(epoch FROM registered_at)::float8 AS registered
    FROM sleet.agents WHERE id = ${id}`;
  if (!agent) return null;
  const shown = version ?? agent.version;
  const rows = await sql`
    SELECT v.version, v.model, v.prompt_fingerprint, v.uri, extract(epoch FROM v.at)::float8 AS at, c.flakes::int AS flakes, s.days::float8 AS days,
           s.net_bps, s.worst_bps, s.index_bps, s.score::float8 AS score, (s.workings->>'priced')::int AS priced, (s.workings->>'waiting')::int AS waiting,
           CASE WHEN v.version = ${shown} THEN s.workings END AS workings
    FROM sleet.agent_versions v
    LEFT JOIN sleet.scores s ON s.agent_id = v.agent_id AND s.version = v.version
    CROSS JOIN LATERAL (SELECT count(*) AS flakes FROM sleet.flakes f WHERE f.agent_id = v.agent_id AND f.version = v.version) c
    WHERE v.agent_id = ${id} ORDER BY v.version DESC LIMIT 200`;
  const chosen = rows.find((r) => r.version === shown);
  if (!chosen) return null;
  return {
    ...agent, shown, workings: chosen.workings ?? null,
    versions: rows.map((r) => ({ version: r.version, model: r.model, fingerprint: r.prompt_fingerprint, uri: r.uri, at: r.at, ...record(r) })),
  };
}

export async function listFlakes(sql, id, { version = null, from } = {}) {
  const [block, log] = before(from);
  const { rows, more } = cut(await sql`
    SELECT f.version, f.idx::text AS idx, f.symbol, f.weight_bps, f.price_e8::text AS price, m.seen_e8::text AS seen, m.candle, f.pack,
           f.tx_hash, f.block::text AS block, f.log_index, extract(epoch FROM f.at)::float8 AS at
    FROM sleet.flakes f LEFT JOIN sleet.flake_marks m USING (agent_id, version, idx)
    WHERE f.agent_id = ${id} AND (${version}::int IS NULL OR f.version = ${version}::int)
      AND (f.block, f.log_index) < (${block}::bigint, ${log}::int)
    ORDER BY f.block DESC, f.log_index DESC LIMIT ${PAGE + 1}`);
  const end = rows.at(-1);
  return {
    flakes: rows.map((r) => ({
      version: r.version, index: r.idx, symbol: r.symbol, weightBps: r.weight_bps, priceE8: r.price, seenE8: r.seen, candle: r.candle,
      far: r.seen === null ? null : isFar(BigInt(r.price), BigInt(r.seen)), pack: r.pack, tx: r.tx_hash, at: r.at,
    })),
    next: more ? `${end.block}-${end.log_index}` : null,
  };
}

/** Null when this is not a vault of our factory, as far as we have read. */
export async function vaultHistory(sql, address, from) {
  const [known] = await sql`SELECT 1 AS yes FROM sleet.vaults WHERE address = ${address}`;
  if (!known) return null;
  const [block, log] = before(from);
  const { rows, more } = cut(await sql`
    SELECT kind, agent, data, block::text AS block, tx_hash AS tx, log_index AS index, extract(epoch FROM at)::float8 AS at
    FROM sleet.vault_events
    WHERE vault = ${address} AND (block, log_index) < (${block}::bigint, ${log}::int)
    ORDER BY block DESC, log_index DESC LIMIT ${PAGE + 1}`);
  const end = rows.at(-1);
  return { events: rows, next: more ? `${end.block}-${end.index}` : null };
}

/** What /api/status says, in one trip: the cursor, and when a price was last stored by markPrices. */
export async function readStatus(sql) {
  const [row] = await sql`
    SELECT m.block::text AS block, CASE WHEN m.updated_at > 'epoch' THEN floor(extract(epoch FROM now() - m.updated_at) / 60)::int END AS lag,
           extract(epoch FROM p.updated_at)::float8 AS priced
    FROM (VALUES (1)) one LEFT JOIN sleet.cursors m ON m.name = 'main' LEFT JOIN sleet.cursors p ON p.name = 'prices'`;
  return { block: row.block, lagMinutes: row.lag, lastPriceAt: row.priced === null ? null : new Date(row.priced * 1000).toISOString() };
}

/** Stores when we last had prices, `at` in ms. It never moves back. */
export const markPrices = (sql, at) => sql`
  INSERT INTO sleet.cursors (name, block, updated_at) VALUES ('prices', 0, ${new Date(at).toISOString()})
  ON CONFLICT (name) DO UPDATE SET updated_at = GREATEST(sleet.cursors.updated_at, EXCLUDED.updated_at)`;

/** The answer of `work`, or null when it takes longer than `ms`. */
export async function within(ms, work) {
  let id;
  const late = new Promise((done) => { id = setTimeout(done, ms, null); });
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(id);
  }
}

/** The last block read, and the minutes since everything up to then had been read. Null before the first full read. */
export async function readCursor(sql) {
  const [row] = await sql`
    SELECT block::text AS block, CASE WHEN updated_at > 'epoch' THEN floor(extract(epoch FROM now() - updated_at) / 60)::int END AS lag
    FROM sleet.cursors WHERE name = 'main'`;
  return { block: row?.block ?? null, lagMinutes: row?.lag ?? null };
}
