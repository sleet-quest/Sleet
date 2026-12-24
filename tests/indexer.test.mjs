// The indexer against a local chain and a real Postgres, signed in as the site's limited role.
// Needs the anvil binary from devDependencies; without it the test is skipped.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { PGlite } from '@electric-sql/pglite';
import { createPublicClient, createTestClient, createWalletClient, encodeEventTopics, http, pad, parseEther, stringToHex, toHex, zeroAddress, zeroHash } from 'viem';
import { foundry } from 'viem/chains';
import { mnemonicToAccount } from 'viem/accounts';
import { artifacts } from './artifacts.mjs';
import { index, syncOne, withLock } from '../lib/server/indexer.js';
import { getAgent, listAgents, listFlakes, markPrices, readCursor, readStatus, vaultHistory, within } from '../lib/server/reads.js';
import { updateScores } from '../lib/server/scores.js';

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
function findAnvil() {
  const system = `${process.platform}-${{ x64: 'amd64', arm64: 'arm64' }[process.arch]}`;
  try {
    return createRequire(import.meta.url).resolve(`@foundry-rs/anvil-${system}/bin/anvil${process.platform === 'win32' ? '.exe' : ''}`);
  } catch {
    return null;
  }
}
const freePort = () => new Promise((done) => {
  const server = createServer().listen(0, '127.0.0.1', () => { const { port } = server.address(); server.close(() => done(port)); });
});
const anvil = findAnvil();
const HOUR = 3600;
const START = Math.floor(Date.now() / 1000 / HOUR) * HOUR - 10 * 24 * HOUR; // ten days ago, because the reads use the real clock

test('from the chain to the pages', { skip: anvil ? false : 'anvil is not installed' }, async (t) => {
  const port = await freePort();
  const node = spawn(anvil, ['--port', String(port), '--silent', '--timestamp', String(START)]);
  t.after(() => node.kill());
  const transport = http(`http://127.0.0.1:${port}`);
  const client = createPublicClient({ chain: foundry, transport, pollingInterval: 20 });
  const time = createTestClient({ chain: foundry, transport, mode: 'anvil' });
  const wallet = createWalletClient({ chain: foundry, transport });
  const [owner, bot, other] = [0, 1, 2].map((addressIndex) => mnemonicToAccount('test test test test test test test test test test test junk', { addressIndex }));
  for (let i = 0; ; i++) {
    try { await client.getBlockNumber(); break; } catch (error) { if (i > 80) throw error; await new Promise((r) => setTimeout(r, 100)); }
  }

  const db = new PGlite();
  t.after(() => db.close());
  const sql = async (s, ...v) => (await db.sql(s, ...v)).rows;
  await db.exec(read('../db/01_schema.sql'));
  await db.exec(read('../db/02_app_role.sql'));
  await db.exec('SET ROLE sleet_app');

  const art = artifacts();
  const done = async (hash) => {
    const receipt = await client.waitForTransactionReceipt({ hash });
    assert.equal(receipt.status, 'success');
    return receipt;
  };
  const deploy = async (name, args = []) => (await done(await wallet.deployContract({ account: owner, ...art[name], args }))).contractAddress;
  const write = async (account, contract, functionName, args = []) => done(await wallet.writeContract({ account, ...contract, functionName, args }));
  const clock = await deploy('SleetClock');
  const factoryOf = async () => ({ address: await deploy('SleetVaultFactory', [clock, parseEther('1')]), abi: art.SleetVaultFactory.abi });
  const factory = await factoryOf();
  const foreign = await factoryOf();
  const registry = { address: await deploy('SleetRegistry'), abi: art.SleetRegistry.abi };
  const contracts = { factory, registry, vaultAbi: art.SleetVault.abi };

  const run = (over = {}) => withLock(sql, 1n, (cursor) => index({ sql, client, contracts, cursor, ...over }));
  const count = async (table) => (await db.query(`SELECT count(*)::int AS n FROM sleet.${table}`)).rows[0].n;
  const settle = () => time.mine({ blocks: 20 });
  const symbol = (text) => stringToHex(text, { size: 32 });
  const log = (name, weight, price) => write(bot, registry, 'logFlake', [1n, symbol(name), weight, price, zeroHash]);

  // a vault and its deposit in the same range, and one from somebody else's factory
  await write(owner, factory, 'createVault');
  await write(owner, foreign, 'createVault');
  const [address] = await client.readContract({ ...factory, functionName: 'vaultsOf', args: [owner.address] });
  const [strange] = await client.readContract({ ...foreign, functionName: 'vaultsOf', args: [owner.address] });
  for (const to of [address, strange]) await done(await wallet.sendTransaction({ account: owner, to, value: 5n }));
  await write(owner, { address, abi: art.SleetVault.abi }, 'setPolicy', [bot.address, zeroAddress, 1n, 2n, 2n ** 128n - 1n, START + 99 * 86_400, 5000, 0]);
  // a name with a zero byte, which Postgres would refuse
  await write(owner, registry, 'register', ['Bad\0 name', 'model-1', zeroHash, '', bot.address]);
  for (let i = 0; i < 5; i++) await log('NVDA', 10_000, 10_000_000_000n);
  await log('nvda', 1, 1n);
  await settle();

  await t.test('one run reads everything of ours and nothing else', async () => {
    const r = await run();
    assert.equal(r.done, true);
    assert.equal(await count('vaults'), 1);
    assert.equal(await count('flakes'), 6);
    const { events } = await vaultHistory(sql, address.toLowerCase());
    assert.deepEqual(events.map((e) => e.kind), ['PolicySet', 'Deposited']);
    assert.equal(events[0].data.lifetime, String(2n ** 128n - 1n));
    assert.equal(events[0].data.frostBps, '5000');
    assert.ok(events[0].at >= START);
    assert.equal(await vaultHistory(sql, strange.toLowerCase()), null);
    const agent = await getAgent(sql, '1');
    assert.equal(agent.name, 'Bad name');
    assert.equal(agent.version, 1);
    assert.deepEqual((await listFlakes(sql, '1')).flakes.map((f) => f.symbol), ['UNKNOWN', 'NVDA', 'NVDA', 'NVDA', 'NVDA', 'NVDA']);
    assert.equal((await readCursor(sql)).lagMinutes, 0);
  });

  await t.test('reading a range twice changes nothing', async () => {
    const all = async () => JSON.stringify(await Promise.all(['vaults', 'vault_events', 'agents', 'agent_versions', 'flakes'].map(async (n) => (await db.query(`SELECT * FROM sleet.${n} ORDER BY 1, 2`)).rows)), (_, v) => (typeof v === 'bigint' ? String(v) : v));
    const before = await all();
    await sql`UPDATE sleet.cursors SET block = 0`;
    await run();
    assert.equal(await all(), before);
  });

  await t.test('one run at a time, and a lost lock cannot move the cursor', async () => {
    await withLock(sql, 1n, async (cursor) => {
      assert.equal(await run(), null);
      await sql`UPDATE sleet.cursors SET locked_til = now() + interval '5 seconds', block = 0`;
      await assert.rejects(index({ sql, client, contracts, cursor: { ...cursor, block: 0n } }), /taken over/);
      await sql`UPDATE sleet.cursors SET locked_til = 'epoch'`;
    });
    assert.ok(await run());
  });

  await t.test('the status is read from the database alone, and does not wait for a slow one', async () => {
    const { block } = await readCursor(sql);
    assert.deepEqual(await readStatus(sql), { block, lagMinutes: 0, lastPriceAt: null });
    const at = Date.parse('2026-12-24T09:00:00Z');
    await markPrices(sql, at);
    await markPrices(sql, at - 60_000);
    assert.equal((await readStatus(sql)).lastPriceAt, '2026-12-24T09:00:00.000Z');
    const began = Date.now();
    assert.equal(await within(50, new Promise(() => {})), null);
    assert.ok(Date.now() - began < 1000);
    assert.equal(await within(5000, Promise.resolve('here')), 'here');
  });

  await t.test('no time left: it says how far it got and stays old', async () => {
    await sql`UPDATE sleet.cursors SET block = 0, updated_at = 'epoch'`;
    const r = await run({ until: 0 });
    assert.deepEqual([r.done, r.to], [false, 0n]);
    assert.equal((await readCursor(sql)).lagMinutes, null);
    await run();
  });

  await t.test('a refused range is halved down to 1,000, an outage is not', async () => {
    // a stand-in chain, because mining this many blocks for real takes minutes
    const spans = [];
    const chain = ({ most = Infinity, name = 'InvalidParamsRpcError', logs = [] }) => ({
      getBlockNumber: async () => 100_020n,
      getBlock: async () => ({ timestamp: BigInt(START) }),
      getLogs: async ({ address: at, fromBlock, toBlock }) => {
        const span = Number(toBlock - fromBlock) + 1;
        spans.push(span);
        if (span > most) throw Object.assign(new Error('too wide'), { name });
        return Array.isArray(at) && at.includes(registry.address) ? logs.filter((l) => l.blockNumber >= fromBlock && l.blockNumber <= toBlock) : [];
      },
    });
    const from0 = async (stub) => {
      await sql`UPDATE sleet.cursors SET block = 0`;
      spans.length = 0;
      return run({ client: chain(stub) });
    };
    await assert.rejects(from0({ most: 500 }), /too wide/);
    assert.equal(spans.at(-1), 1000);
    await assert.rejects(from0({ most: 500, name: 'TimeoutError' }), /too wide/);
    assert.equal(spans.length, 1);
    const r = await from0({ most: 30_000 });
    assert.deepEqual([r.done, r.to], [true, 100_000n]);

    // 1,200 blocks with something in each: split, so that a run always gets somewhere
    const [topic] = encodeEventTopics({ abi: registry.abi, eventName: 'AgentRetired' });
    const logs = Array.from({ length: 1200 }, (_, i) => ({
      address: registry.address, topics: [topic, pad(toHex(999), { size: 32 })], data: '0x', blockNumber: BigInt(1 + i * 80), logIndex: 0, transactionHash: zeroHash,
    }));
    const busy = await from0({ logs });
    assert.deepEqual([busy.done, busy.events], [true, 1200]);
    assert.ok(spans.length > 4);
    await sql`UPDATE sleet.cursors SET block = 0`;
    await run();
  });

  await t.test('one transaction can be stored before the indexer gets there, and an old one cannot undo a newer', async () => {
    const first = await write(owner, registry, 'setOperator', [1n, other.address]);
    assert.equal(await syncOne({ sql, client, contracts, hash: first.transactionHash }), 1);
    assert.equal((await getAgent(sql, '1')).operator, other.address.toLowerCase());
    await write(owner, registry, 'setOperator', [1n, bot.address]);
    await settle();
    await run();
    await syncOne({ sql, client, contracts, hash: first.transactionHash });
    assert.equal((await getAgent(sql, '1')).operator, bot.address.toLowerCase());
    const made = await write(owner, factory, 'createVault');
    assert.equal(await syncOne({ sql, client, contracts, hash: made.transactionHash }), 1);
    assert.equal(await count('vaults'), 2);
    const stray = await write(owner, foreign, 'createVault');
    assert.equal(await syncOne({ sql, client, contracts, hash: stray.transactionHash }), 0);
    assert.equal(await syncOne({ sql, client, contracts, hash: zeroHash }), null);
  });

  // NVDA goes from 100 to 110 on the fifth day; the index stands still
  const asked = { candles: 0 };
  const source = {
    symbols: async () => ['NVDA', 'SP500'],
    candle: async (_, size) => { asked.candles += 1; return size === '1h' ? '100' : null; },
    hours: async (name, from, to) => Object.fromEntries(Array.from({ length: (to - from) / HOUR + 1 }, (_, i) => from + i * HOUR)
      .map((h) => [h, name === 'NVDA' && h > START + 5 * 86_400 ? 110 : 100])),
  };

  await t.test('prices and a score', async () => {
    assert.deepEqual(await updateScores({ sql, source }), { marked: 5, scored: 1 });
    assert.equal(asked.candles, 15);
    const [row] = (await listAgents(sql)).agents;
    assert.deepEqual([row.netBps, row.worstBps, row.indexBps, row.score, row.waiting, row.flakes], [989, 10, 0, 9.89, 1, 6]);
    assert.equal((await listFlakes(sql, '1', { version: 1 })).flakes[1].candle, '1h');
    assert.deepEqual(await updateScores({ sql, source }), { marked: 0, scored: 0 });
  });

  await t.test('a new version starts empty, and the old record stays', async () => {
    await write(owner, registry, 'revise', [1n, 'model-2', zeroHash, 'https://a.example']);
    await write(owner, registry, 'register', ['Second', 'model-1', zeroHash, '', bot.address]);
    await settle();
    await run();
    const agent = await getAgent(sql, '1');
    assert.equal(agent.version, 2);
    assert.deepEqual(agent.versions.map((v) => [v.version, v.flakes, v.netBps]), [[2, 0, null], [1, 6, 989]]);
    assert.ok((await getAgent(sql, '1', 1)).workings.hours.length > 200);
    assert.equal(await getAgent(sql, '1', 3), null);
    assert.equal((await listAgents(sql)).agents.length, 1);
    assert.equal((await listAgents(sql, { all: true })).agents.length, 2);
  });

  await t.test('a retired agent is worked out once more and then stays', async () => {
    await write(owner, registry, 'retire', [1n]);
    await settle();
    await run();
    assert.equal((await getAgent(sql, '1')).retired, true);
    assert.equal((await updateScores({ sql, source })).scored, 1);
    assert.equal((await updateScores({ sql, source })).scored, 0);
  });

  await t.test('flakes come 50 at a time', async () => {
    for (let i = 0; i < 52; i++) await write(bot, registry, 'logFlake', [2n, symbol('SP500'), i, 1n, zeroHash]);
    await settle();
    await run();
    const first = await listFlakes(sql, '2');
    const second = await listFlakes(sql, '2', { from: first.next });
    assert.deepEqual([first.flakes.length, second.flakes.length, second.next], [50, 2, null]);
    assert.equal(second.flakes.at(-1).index, '0');
  });
});
