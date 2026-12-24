// Copies what our contracts log into Postgres. Plain functions that take `sql` and a viem client,
// so the tests can run them against a real Postgres and a local chain.
import { parseEventLogs } from 'viem';
import { symbolText } from '../replay.js';
import { isOutage } from '../vault/history.js';

const CURSOR = 'main';
const BEHIND = 20n; // blocks left for the chain to settle
const WIDEST = 100_000n; // the most the public RPC takes for a list of addresses
const NARROWEST = 1_000n;
const ADDRESSES = 100;
const MANY_BLOCKS = 500; // more block times than this in one range, and the range is split
const AT_ONCE = 20;
const ROWS = 500;

const lower = (v) => v.toLowerCase();
const iso = (seconds) => new Date(Number(seconds) * 1000).toISOString();
const chunks = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

/** Text from the chain. Postgres refuses a zero byte, and one agent's name must not stop the indexer. */
const plain = (text) => text.replace(/[\p{C}\p{Z}]+/gu, ' ').trim();

// ---- one run at a time

/** Runs `work(cursor)` if nobody else is at it. Returns null when somebody is. */
export async function withLock(sql, start, work) {
  const first = start > 0n ? start - 1n : 0n;
  await sql`INSERT INTO sleet.cursors (name, block, updated_at) VALUES (${CURSOR}, ${String(first)}, 'epoch') ON CONFLICT DO NOTHING`;
  const [mine] = await sql`
    UPDATE sleet.cursors SET locked_til = now() + interval '60 seconds'
    WHERE name = ${CURSOR} AND locked_til < now()
    RETURNING block::text AS block, locked_til::text AS lock`;
  if (!mine) return null;
  try {
    return await work({ block: BigInt(mine.block), lock: mine.lock });
  } finally {
    await sql`UPDATE sleet.cursors SET locked_til = 'epoch' WHERE name = ${CURSOR} AND locked_til = ${mine.lock}::timestamptz`;
  }
}

/** Only the holder of the lock can move the cursor, so a run that took too long cannot move it back. */
async function moveCursor(sql, lock, block) {
  const moved = await sql`
    UPDATE sleet.cursors SET block = ${String(block)}
    WHERE name = ${CURSOR} AND locked_til = ${lock}::timestamptz RETURNING name`;
  if (!moved.length) throw new Error('Another run has taken over');
}

// ---- from logs to rows

/** Seconds of every block in `blocks`, each asked for once. */
async function blockTimes(client, blocks) {
  const times = new Map();
  for (const part of chunks([...blocks], AT_ONCE)) {
    await Promise.all(part.map(async (n) => times.set(n, (await client.getBlock({ blockNumber: n })).timestamp)));
  }
  return times;
}

const asText = (args) => Object.fromEntries(Object.entries(args).map(([key, v]) => [
  key, typeof v === 'bigint' || typeof v === 'number' ? String(v) : typeof v === 'string' ? lower(v) : v,
]));

/** Decoded events, oldest first. `vaults` are the only addresses whose vault events count. */
function decode({ factory, registry, vaultAbi }, logs, vaults) {
  const from = (abi, wanted) => parseEventLogs({ abi, logs: logs.filter((l) => wanted(lower(l.address))) });
  const ours = [
    ...from(factory.abi, (a) => a === lower(factory.address)),
    ...from(registry.abi, (a) => a === lower(registry.address)),
    ...from(vaultAbi, (a) => vaults.has(a)),
  ];
  return ours.sort((a, b) => Number(a.blockNumber - b.blockNumber) || a.logIndex - b.logIndex);
}

/**
 * Stores decoded events. Everything may run twice: rows that exist stay as they are, and what can change
 * about an agent is only taken from blocks the cursor has not passed.
 * Rows about an agent we do not know yet are left for the indexer, which reads in order.
 */
async function save(sql, events, times) {
  const of = (name) => events.filter((e) => e.eventName === name);
  const at = (e) => iso(times.get(e.blockNumber));
  const each = async (list, write) => {
    for (const part of chunks(list, ROWS)) await write(JSON.stringify(part));
  };

  await each(of('VaultCreated').map((e) => ({
    address: lower(e.args.vault), owner: lower(e.args.owner), number: String(e.args.number), block: String(e.blockNumber), tx: e.transactionHash, at: at(e),
  })), (rows) => sql`
    INSERT INTO sleet.vaults (address, owner, number, block, tx_hash, created_at)
    SELECT address, owner, number, block, tx, at
    FROM jsonb_to_recordset(${rows}::jsonb) AS x(address text, owner text, number bigint, block bigint, tx text, at timestamptz)
    ON CONFLICT DO NOTHING`);

  await each(of('AgentRegistered').map((e) => ({
    id: String(e.args.agentId), builder: lower(e.args.builder), operator: lower(e.args.operator), name: plain(e.args.name) || 'unnamed', at: at(e),
  })), (rows) => sql`
    INSERT INTO sleet.agents (id, builder, operator, name, version, registered_at)
    SELECT id, builder, operator, name, 0, at
    FROM jsonb_to_recordset(${rows}::jsonb) AS x(id bigint, builder text, operator text, name text, at timestamptz)
    ON CONFLICT DO NOTHING`);

  const versions = of('AgentVersion').map((e) => ({
    id: String(e.args.agentId), version: e.args.version, model: plain(e.args.model) || 'unnamed', print: e.args.promptFingerprint, uri: plain(e.args.uri), at: at(e),
  }));
  await each(versions, (rows) => sql`
    INSERT INTO sleet.agent_versions (agent_id, version, model, prompt_fingerprint, uri, at)
    SELECT x.id, x.version, x.model, x.print, x.uri, x.at
    FROM jsonb_to_recordset(${rows}::jsonb) AS x(id bigint, version integer, model text, print text, uri text, at timestamptz)
    JOIN sleet.agents a ON a.id = x.id
    ON CONFLICT DO NOTHING`);
  await each(versions, (rows) => sql`
    UPDATE sleet.agents a SET version = GREATEST(a.version, x.version)
    FROM (SELECT id, max(version) AS version FROM jsonb_to_recordset(${rows}::jsonb) AS r(id bigint, version integer) GROUP BY id) x
    WHERE a.id = x.id`);

  // the last one for each agent; an old receipt sent to /api/sync must not bring back an old operator
  const operators = new Map(of('OperatorChanged').map((e) => [e.args.agentId, { id: String(e.args.agentId), operator: lower(e.args.operator), block: String(e.blockNumber) }]));
  await each([...operators.values()], (rows) => sql`
    UPDATE sleet.agents a SET operator = x.operator
    FROM jsonb_to_recordset(${rows}::jsonb) AS x(id bigint, operator text, block bigint)
    WHERE a.id = x.id AND x.block > (SELECT block FROM sleet.cursors WHERE name = ${CURSOR})`);
  await each(of('AgentRetired').map((e) => ({ id: String(e.args.agentId) })), (rows) => sql`
    UPDATE sleet.agents a SET retired = true
    FROM jsonb_to_recordset(${rows}::jsonb) AS x(id bigint) WHERE a.id = x.id`);

  await each(of('Flake').map((e) => ({
    tx: e.transactionHash, log: e.logIndex, id: String(e.args.agentId), version: e.args.version, idx: String(e.args.index),
    symbol: symbolText(e.args.symbol), weight: e.args.weightBps, price: String(e.args.priceE8), reason: e.args.reasonHash,
    pack: e.args.pack, block: String(e.blockNumber), at: iso(e.args.at),
  })), (rows) => sql`
    INSERT INTO sleet.flakes (tx_hash, log_index, agent_id, version, idx, symbol, weight_bps, price_e8, reason_hash, pack, block, at)
    SELECT x.tx, x.log, x.id, x.version, x.idx, x.symbol, x.weight, x.price, x.reason, x.pack, x.block, x.at
    FROM jsonb_to_recordset(${rows}::jsonb) AS x(tx text, log integer, id bigint, version integer, idx bigint, symbol text,
      weight integer, price numeric, reason text, pack text, block bigint, at timestamptz)
    JOIN sleet.agents a ON a.id = x.id
    ON CONFLICT DO NOTHING`);

  const onVault = new Set(['Deposited', 'Withdrawn', 'PolicySet', 'RecipientSet', 'VaultFrozenSet', 'AgentFrozenSet', 'AgentRevoked', 'Spent']);
  await each(events.filter((e) => onVault.has(e.eventName)).map((e) => ({
    tx: e.transactionHash, log: e.logIndex, vault: lower(e.address), kind: e.eventName, agent: e.args.agent ? lower(e.args.agent) : null,
    data: asText(e.args), block: String(e.blockNumber), at: at(e),
  })), (rows) => sql`
    INSERT INTO sleet.vault_events (tx_hash, log_index, vault, kind, agent, data, block, at)
    SELECT tx, log, vault, kind, agent, data, block, at
    FROM jsonb_to_recordset(${rows}::jsonb) AS x(tx text, log integer, vault text, kind text, agent text, data jsonb, block bigint, at timestamptz)
    ON CONFLICT DO NOTHING`);
}

const createdIn = (contracts, logs) => decode(contracts, logs, new Set())
  .filter((e) => e.eventName === 'VaultCreated').map((e) => lower(e.args.vault));

// ---- the two ways in

class TooBusy extends Error {}

async function indexRange({ sql, client, contracts, vaults, from, to }) {
  const read = (address) => client.getLogs({ address, fromBlock: from, toBlock: to });
  const logs = await read([contracts.factory.address, contracts.registry.address]);
  // a vault made in this range has its own events in it too
  const all = new Set([...vaults, ...createdIn(contracts, logs)]);
  for (const part of chunks(chunks([...all], ADDRESSES), 5)) logs.push(...(await Promise.all(part.map(read))).flat());

  const events = decode(contracts, logs, all);
  const blocks = new Set(events.map((e) => e.blockNumber));
  if (blocks.size > MANY_BLOCKS && to - from + 1n > NARROWEST) throw new TooBusy('Too many blocks for one range');
  await save(sql, events, await blockTimes(client, blocks));
  for (const address of all) vaults.add(address);
  return events.length;
}

/**
 * Reads from the cursor to the newest block minus 20. Needs the lock from withLock.
 * Returns { from, to, head, events, done }; `done` is false when the time ran out first.
 */
export async function index({ sql, client, contracts, cursor, now = Date.now, until = now() + 40_000 }) {
  const head = await client.getBlockNumber({ cacheTime: 0 }) - BEHIND;
  const vaults = new Set((await sql`SELECT address FROM sleet.vaults`).map((r) => r.address));
  let at = cursor.block;
  let span = WIDEST;
  let events = 0;
  while (at < head && now() < until) {
    const to = at + span < head ? at + span : head;
    try {
      events += await indexRange({ sql, client, contracts, vaults, from: at + 1n, to });
    } catch (error) {
      // only the RPC's own refusals get better with fewer blocks; a database error or an outage does not
      const refused = error instanceof TooBusy || (error?.name?.endsWith('RpcError') || error?.name === 'HttpRequestError') && !isOutage(error);
      const next = (to - at) / 2n;
      if (!refused || to - at <= NARROWEST) throw error;
      span = next > NARROWEST ? next : NARROWEST;
      continue;
    }
    await moveCursor(sql, cursor.lock, to);
    at = to;
    span = span * 2n < WIDEST ? span * 2n : WIDEST;
  }
  const done = at >= head;
  // updated_at is the last time we had read everything, so the pages can say how old they are
  if (done) await sql`UPDATE sleet.cursors SET updated_at = now() WHERE name = ${CURSOR} AND locked_til = ${cursor.lock}::timestamptz`;
  return { from: cursor.block + 1n, to: at, head, events, done };
}

/** One transaction, ahead of the cursor. Returns how many of its events are ours, or null when the chain has no such receipt. */
export async function syncOne({ sql, client, contracts, hash }) {
  let receipt;
  try {
    receipt = await client.getTransactionReceipt({ hash });
  } catch (error) {
    if (error?.name === 'TransactionReceiptNotFoundError') return null;
    throw error;
  }
  if (receipt.status !== 'success') return 0;
  const emitters = JSON.stringify([...new Set(receipt.logs.map((l) => lower(l.address)))]);
  const known = await sql`SELECT address FROM sleet.vaults WHERE address IN (SELECT jsonb_array_elements_text(${emitters}::jsonb))`;
  const vaults = new Set([...known.map((r) => r.address), ...createdIn(contracts, receipt.logs)]);
  const events = decode(contracts, receipt.logs, vaults);
  if (events.length) await save(sql, events, await blockTimes(client, new Set([receipt.blockNumber])));
  return events.length;
}
