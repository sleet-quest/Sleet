import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
// the chain fixture lives in the repo, not in the published package
import { NAME, skip, startChain, URI } from '../../../tests/local-chain.mjs';

const BIN = fileURLToPath(new URL('../bin/sleet-mcp.js', import.meta.url));

/** The smallest MCP client: one JSON message a line, answers matched by id. Anything else on stdout fails the test. */
function open(env) {
  const { PATH, Path, SystemRoot } = process.env;
  const base = Object.fromEntries(Object.entries({ PATH: PATH ?? Path, SystemRoot }).filter(([, v]) => v));
  const child = spawn(process.execPath, [BIN], { env: { ...base, ...env }, stdio: ['pipe', 'pipe', 'inherit'] });
  const waiting = new Map();
  const gone = new Promise((done) => child.once('exit', (code) => {
    for (const { fail } of waiting.values()) fail(new Error('the server stopped'));
    done(code);
  }));
  createInterface({ input: child.stdout }).on('line', (line) => {
    const m = JSON.parse(line);
    const w = waiting.get(m.id);
    waiting.delete(m.id);
    if (m.error) w?.fail(Object.assign(new Error(m.error.message), { code: m.error.code })); else w?.done(m.result);
  });
  let id = 0;
  const write = (m) => child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...m })}\n`);
  return {
    request: (method, params = {}) => new Promise((done, fail) => { waiting.set(++id, { done, fail }); write({ id, method, params }); }),
    notify: (method) => write({ method }),
    close: () => { child.stdin.end(); return gone; },
    kill: () => child.kill(),
  };
}

test('the server over stdio, against the real contracts on a local chain', { skip }, async (t) => {
  let c;
  let client;
  let hello;
  before(async () => {
    c = await startChain();
    client = open(c.env);
    hello = await client.request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } });
    client.notify('notifications/initialized');
  });
  after(() => { client?.kill(); c?.stop(); });
  const call = async (name, args = {}) => {
    const r = await client.request('tools/call', { name, arguments: args });
    if (!r.isError) assert.deepEqual(JSON.parse(r.content[0].text), r.structuredContent);
    return r;
  };

  await t.test('four tools, all marked read-only', async () => {
    const { tools } = await client.request('tools/list');
    assert.deepEqual(tools.map((x) => x.name), ['market_phase', 'vault_status', 'check_spend', 'agent_record']);
    assert.ok(tools.every((x) => x.annotations.readOnlyHint && !x.annotations.destructiveHint));
    assert.match(hello.instructions, /untrusted_text/);
  });
  await t.test('market_phase', async () => {
    assert.equal((await call('market_phase')).structuredContent.phase, 'thaw');
  });
  await t.test('vault_status', async () => {
    const { structuredContent: v } = await call('vault_status', { vault: c.vault });
    const [eth, token] = v.agents[0].limits;
    assert.deepEqual([v.balance_eth, eth.can_spend_now, eth.kept_overnight_percent, eth.native_eth], ['0.05', '0.01', 50, true]);
    assert.deepEqual([token.token_symbol, token.can_spend_now, token.can_spend_now_units], [{ untrusted_text: '' }, null, '0']);
  });
  await t.test('check_spend', async () => {
    const ask = (amount) => call('check_spend', { vault: c.vault, agent: c.agent.address, to: c.shop.address, amount });
    assert.equal((await ask('0.01')).structuredContent.would_go_through, true);
    assert.equal((await ask('0.02')).structuredContent.verdict, 'over_spend_limit');
  });
  await t.test('agent_record keeps other people’s text in untrusted_text', async () => {
    const { structuredContent: a } = await call('agent_record', { agent_id: '1' });
    assert.equal(a.record_is_whole, true);
    assert.deepEqual(a.name, { untrusted_text: NAME });
    assert.deepEqual(a.versions[0].declared_uri, { untrusted_text: URI });
    assert.deepEqual(a.latest_flakes.map((f) => f.symbol), [{ untrusted_text: 'TSLA' }]);
    // nowhere else
    const strip = (_, v) => (v && typeof v === 'object' && 'untrusted_text' in v ? undefined : v);
    assert.doesNotMatch(JSON.stringify(a, strip), /Example agent|example-model|ignore-all-rules|TSLA/);
  });
  await t.test('a wrong input is an error in plain words, and an unknown field is refused', async () => {
    const wrong = await call('vault_status', { vault: c.factory });
    assert.equal(wrong.isError, true);
    assert.match(wrong.content[0].text, /not a Sleet vault/);
    const extra = await client.request('tools/call', { name: 'market_phase', arguments: { key: 'x' } }).catch(() => ({ isError: true }));
    assert.equal(extra.isError, true);
  });  await t.test('it stops by itself when the app closes its input', { timeout: 10_000 }, async () => {
    assert.equal(await client.close(), 0);
  });
});
