// The endpoint at /mcp, asked over HTTP messages the way an AI app asks. app/mcp/route.js only wires it to Next.js.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createServer as createHttp } from 'node:http';
import { PGlite } from '@electric-sql/pglite';
import { zeroHash } from 'viem';
import { mcpUrlConfig } from '../lib/docs/samples.js';
import { takeHit } from '../lib/server/auth.js';
import { CALLS, MOST_BYTES, mcpEndpoint, onlyPost, TOOL_MS } from '../lib/server/mcp.js';
import { connect } from '../packages/mcp/src/core.js';
import { NAME, skip, startChain, URI } from './local-chain.mjs';

const SITE = 'https://sleet.example';
const TOOLS = ['market_phase', 'vault_status', 'check_spend', 'agent_record'];
const LONG = 'https://example.com/'.padEnd(200, 'x'); // the registry takes no longer link
const ZERO = '0x0000000000000000000000000000000000000001';
const endpoint = (over = {}) => mcpEndpoint({ env: {}, site: SITE, allow: async () => true, ...over });

const HEADERS = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' };
const post = (serve, body, headers = {}) => serve(new Request(`${SITE}/mcp`, {
  method: 'POST', headers: { ...HEADERS, ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body),
}));
/** The one answer in a response, which comes as JSON or as a single event. */
async function answer(response) {
  const text = await response.text();
  if (!response.headers.get('content-type').startsWith('text/event-stream')) return JSON.parse(text);
  const data = text.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).filter(Boolean);
  assert.equal(data.length, 1);
  return JSON.parse(data[0]);
}
/** The 2025 protocol, which most apps speak today. */
const older = async (serve, method, params = {}) => answer(await post(serve, { jsonrpc: '2.0', id: 1, method, params }, { 'mcp-protocol-version': '2025-06-18' }));
/** The 2026-07-28 protocol. */
const newer = async (serve, method, params = {}) => answer(await post(serve, {
  jsonrpc: '2.0', id: 1, method,
  params: {
    ...params,
    _meta: {
      'io.modelcontextprotocol/protocolVersion': '2026-07-28',
      'io.modelcontextprotocol/clientInfo': { name: 'test', version: '0' },
      'io.modelcontextprotocol/clientCapabilities': {},
    },
  },
}, { 'mcp-protocol-version': '2026-07-28', 'mcp-method': method, ...(params.name && { 'mcp-name': params.name }) }));

test('the four tools, listed over both protocols without a sign-in', async () => {
  const serve = endpoint();
  const hello = await post(serve, { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } } });
  assert.deepEqual([hello.status, hello.headers.get('mcp-session-id'), hello.headers.get('set-cookie'), hello.headers.get('cache-control')], [200, null, null, 'no-store']);
  assert.match((await answer(hello)).result.instructions, /untrusted_text/);
  for (const ask of [older, newer]) {
    const { tools } = (await ask(serve, 'tools/list')).result;
    assert.deepEqual(tools.map((t) => t.name), TOOLS);
    for (const t of tools) {
      assert.equal(t.inputSchema.additionalProperties, false, t.name);
      assert.equal(t.annotations.readOnlyHint, true, t.name);
    }
  }
});

test('the site has no tool of its own, so it cannot differ from packages/mcp', () => {
  const text = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
  assert.match(text('../lib/server/mcp.js'), /from '\.\.\/\.\.\/packages\/mcp\/src\/server\.js'/);
  for (const path of ['../lib/server/mcp.js', '../app/mcp/route.js']) {
    assert.doesNotMatch(text(path), /registerTool|createWalletClient|sendTransaction|writeContract|cookies|currentWallet/, path);
  }
  const [site, mcp] = ['../package.json', '../packages/mcp/package.json'].map((p) => JSON.parse(text(p)).dependencies['@modelcontextprotocol/server']);
  assert.equal(site, mcp, 'both must ask for the same SDK');
});

test('a page on another site is turned away; our own page and an app without an origin are not', async () => {
  let counted = 0;
  const serve = endpoint({ allow: async () => { counted++; return true; } });
  const list = { jsonrpc: '2.0', id: 1, method: 'tools/list' };
  for (const origin of ['https://evil.example', 'http://sleet.example', 'https://sleet.example.evil.example', 'null', '']) {
    assert.equal((await post(serve, list, { origin })).status, 403, origin);
  }
  assert.equal(counted, 0);
  assert.equal((await post(serve, list, { origin: SITE })).status, 200);
  assert.equal((await post(serve, list)).status, 200);
});

test('a body that is too big, broken, a list or not JSON is refused in plain words', async () => {
  const serve = endpoint();
  const list = { jsonrpc: '2.0', id: 1, method: 'tools/list' };
  const full = JSON.stringify(list).padEnd(MOST_BYTES);
  assert.equal((await post(serve, full)).status, 200);
  assert.equal((await post(serve, `${full} `)).status, 413);
  // without a content-length the bytes are counted as they come
  const stream = new Blob(['x'.repeat(MOST_BYTES), 'x']).stream();
  const streamed = await serve(new Request(`${SITE}/mcp`, { method: 'POST', headers: HEADERS, body: stream, duplex: 'half' }));
  assert.equal(streamed.status, 413);
  assert.match((await answer(streamed)).error.message, /too big/);
  for (const [body, status, headers] of [['{', 400], ['', 400], [[list, list], 400], [{ ...list, method: 'subscriptions/listen' }, 404], [list, 415, { 'content-type': 'text/plain' }]]) {
    const r = await post(serve, body, headers);
    assert.equal(r.status, status, JSON.stringify(body));
    assert.doesNotMatch(await r.text(), /\bat \S+:\d+|node_modules|SyntaxError/);
  }
  for (const body of ['null', '1', '{}', '"x"']) assert.equal((await post(serve, body)).status, 400, body);
});

test('GET and DELETE say what the link is for', async () => {
  const r = onlyPost();
  assert.deepEqual([r.status, r.headers.get('allow')], [405, 'POST']);
  assert.match((await r.json()).error.message, /\/docs\/tools/);
});

test('call 61 in a minute is refused, and another visitor is not', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec('CREATE ROLE authenticated; CREATE ROLE anonymous;');
  await db.exec(fs.readFileSync(new URL('../db/01_schema.sql', import.meta.url), 'utf8'));
  const sql = async (s, ...v) => (await db.sql(s, ...v)).rows;
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-28T16:00:00Z') });
  // the same counter the site uses; a route gives it a hash of the visitor's address
  const serve = endpoint({ allow: (request) => takeHit(sql, `mcp:${request.headers.get('x-real-ip')}`, CALLS, 60) });
  const ask = (who) => post(serve, { jsonrpc: '2.0', id: 1, method: 'ping' }, { 'x-real-ip': who });
  for (let i = 0; i < 60; i++) assert.equal((await ask('a')).status, 200);
  const refused = await ask('a');
  assert.deepEqual([refused.status, refused.headers.get('retry-after')], [429, '60']);
  assert.match((await refused.json()).error.message, /Too many calls/);
  assert.equal((await ask('b')).status, 200);
  t.mock.timers.tick(60_000);
  assert.equal((await ask('a')).status, 200);
});

test('when the chain does not answer', async (t) => {
  let asked = 0;
  const silent = createHttp(() => { asked++; }); // takes the question and never answers
  await new Promise((done) => silent.listen(0, '127.0.0.1', done));
  t.after(() => { silent.closeAllConnections(); silent.close(); });
  const url = `http://127.0.0.1:${silent.address().port}/secret-key`;
  const ask = async (serve, name, args) => {
    const { result } = await older(serve, 'tools/call', { name, arguments: args });
    assert.equal(result.isError, true, name);
    assert.doesNotMatch(JSON.stringify(result), /127\.0\.0\.1|secret-key|node_modules|\bat \S+:\d+/, name);
    return result.content[0].text;
  };
  const args = [{}, { vault: ZERO }, { vault: ZERO, agent: ZERO, to: ZERO, amount: '1' }, { agent_id: '1' }];

  await t.test('every tool stops at its limit and asks nothing more', async () => {
    assert.equal(TOOL_MS, 20_000);
    const serve = endpoint({ env: { SLEET_RPC_URL: url }, ms: 300 });
    for (const [i, name] of TOOLS.entries()) {
      const began = Date.now();
      assert.match(await ask(serve, name, args[i]), /longer than 0\.3 seconds/);
      assert.ok(Date.now() - began < 3000, name);
    }
    assert.ok(asked > 0);
  });
  await t.test('a read after the limit never reaches the chain', async () => {
    let questions = 0;
    const slow = createHttp((request, response) => {
      questions++;
      let text = '';
      request.on('data', (d) => { text += d; }).on('end', () => setTimeout(() => {
        const one = ({ id }) => ({ jsonrpc: '2.0', id, result: { number: '0x1', timestamp: '0x1', transactions: [] } });
        const body = JSON.parse(text);
        response.setHeader('content-type', 'application/json');
        response.end(JSON.stringify(Array.isArray(body) ? body.map(one) : one(body)));
      }, 200));
    });
    await new Promise((done) => slow.listen(0, '127.0.0.1', done));
    t.after(() => slow.close());
    const env = { SLEET_RPC_URL: `http://127.0.0.1:${slow.address().port}` };
    // the first of two reads answers after the limit, so the second is never asked
    assert.match(await ask(endpoint({ env, ms: 50 }), 'market_phase', {}), /longer than/);
    await new Promise((r) => setTimeout(r, 500));
    assert.equal(questions, 1);
    // with time enough, both are asked
    await ask(endpoint({ env, ms: 5000 }), 'market_phase', {});
    assert.ok(questions > 2);
  });
  await t.test('nobody there at all', async () => {
    const serve = endpoint({ env: { SLEET_RPC_URL: 'http://127.0.0.1:1/secret-key' } });
    for (const [i, name] of TOOLS.entries()) assert.match(await ask(serve, name, args[i]), /The chain did not answer/);
  });
});

test('every tool, against the real contracts on a local chain', { skip }, async (t) => {
  let c;
  let serve;
  before(async () => {
    c = await startChain();
    serve = endpoint({ env: c.env });
  });
  after(() => c?.stop());
  const call = async (name, args = {}) => {
    const [a, b] = [await older(serve, 'tools/call', { name, arguments: args }), await newer(serve, 'tools/call', { name, arguments: args })];
    assert.ok(a.result && b.result, JSON.stringify([a, b]));
    assert.deepEqual(a.result.content, b.result.content);
    if (!a.result.isError) assert.deepEqual(JSON.parse(a.result.content[0].text), a.result.structuredContent);
    return a.result;
  };

  await t.test('market_phase', async () => {
    assert.equal((await call('market_phase')).structuredContent.phase, 'thaw');
  });
  await t.test('vault_status', async () => {
    const { structuredContent: v } = await call('vault_status', { vault: c.vault });
    assert.deepEqual([v.vault, v.balance_eth, v.agents[0].limits[0].can_spend_now], [c.vault, '0.05', '0.01']);
  });
  await t.test('check_spend', async () => {
    const ask = async (amount) => (await call('check_spend', { vault: c.vault, agent: c.agent.address, to: c.shop.address, amount })).structuredContent.verdict;
    assert.deepEqual([await ask('0.01'), await ask('0.02')], ['ok', 'over_spend_limit']);
  });
  await t.test('agent_record keeps other people’s text in untrusted_text, 200 characters at most', async () => {
    await c.send(c.owner, 'SleetRegistry', c.registry, 'revise', [1n, 'm', zeroHash, LONG]);
    const { structuredContent: a } = await call('agent_record', { agent_id: '1' });
    assert.equal(a.record_is_whole, true);
    assert.deepEqual([a.name, a.versions[0].declared_uri], [{ untrusted_text: NAME }, { untrusted_text: URI }]);
    assert.equal(a.versions.at(-1).declared_uri.untrusted_text, LONG);
    const texts = [];
    const outside = JSON.stringify(a, (_, v) => (v && typeof v === 'object' && 'untrusted_text' in v ? void texts.push(v.untrusted_text) : v));
    assert.ok(texts.length > 3 && texts.every((x) => x.length <= 200));
    assert.doesNotMatch(outside, /Example agent|example-model|ignore-all-rules|example\.com/);
  });
  await t.test('a wrong input is an error in plain words, and an unknown field is refused', async () => {
    const wrong = await call('vault_status', { vault: c.factory });
    assert.deepEqual([wrong.isError, wrong.content[0].text], [true, 'This address is not a Sleet vault. The factory does not know it.']);
    assert.match((await call('agent_record', { agent_id: '0' })).content[0].text, /whole number from 1 up/);
    for (const [name, args] of [['market_phase', { key: 'x' }], ['vault_status', {}], ['vault_status', { vault: 5 }], ['vault_status', { vault: c.vault, extra: 1 }], ['send_money', {}]]) {
      const r = await older(serve, 'tools/call', { name, arguments: args });
      assert.ok(r.error || r.result.isError, name);
      assert.doesNotMatch(JSON.stringify(r), /node_modules|127\.0\.0\.1/);
    }
  });
});

test('the settings in the docs are JSON with the link in them, and the packages’ own addresses are the site’s defaults', () => {
  assert.equal(JSON.parse(mcpUrlConfig(`${SITE}/mcp`)).mcpServers.sleet.url, `${SITE}/mcp`);
  const blank = { SLEET_RPC_URL: '', SLEET_CLOCK_ADDRESS: undefined };
  assert.equal(connect(blank).clock, connect().clock);
});
