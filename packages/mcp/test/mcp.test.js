import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
// the chain fixture lives in the repo, not in the published package
import { NAME, skip, startChain, URI } from '../../../tests/local-chain.mjs';

const BIN = fileURLToPath(new URL('../bin/sleet-mcp.js', import.meta.url));

test('the server over stdio, against the real contracts on a local chain', { skip }, async (t) => {
  let c;
  const client = new Client({ name: 'test', version: '0' });
  before(async () => {
    c = await startChain();
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [BIN], env: c.env }));
  });
  after(async () => { await client.close(); c?.stop(); });
  const call = async (name, args = {}) => {
    const r = await client.callTool({ name, arguments: args });
    if (!r.isError) assert.deepEqual(JSON.parse(r.content[0].text), r.structuredContent);
    return r;
  };

  await t.test('four tools, all marked read-only', async () => {
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map((x) => x.name), ['market_phase', 'vault_status', 'check_spend', 'agent_record']);
    assert.ok(tools.every((x) => x.annotations.readOnlyHint && !x.annotations.destructiveHint));
    assert.match(client.getInstructions(), /untrusted_text/);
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
    const extra = await client.callTool({ name: 'market_phase', arguments: { key: 'x' } }).catch(() => ({ isError: true }));
    assert.equal(extra.isError, true);
  });
});
