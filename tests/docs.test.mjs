// The programs shown in /docs are written to files and run as a reader would run them, on a local chain.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEther } from 'viem';
import { DOCS } from '../lib/docs/pages.js';
import { ENV_FILE, flakeSample, LOOK, MCP_CONFIG, MCP_CONFIG_LOCAL, SCORE_EXAMPLE, setupSample, SPEND } from '../lib/docs/samples.js';
import { scoreVersion } from '../lib/server/scores.js';
import { runNode, skip, startChain } from './local-chain.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

test('every page in the list exists', () => {
  for (const { slug } of DOCS) assert.ok(fs.existsSync(path.join(root, 'app/docs', slug, 'page.jsx')), slug);
});

test('wherever the docs speak of depositing, the page says unaudited', () => {
  for (const { slug } of DOCS) {
    const text = fs.readFileSync(path.join(root, 'app/docs', slug, 'page.jsx'), 'utf8');
    if (/\bdeposit/i.test(text.replace(/deposit_cap|Deposits and withdrawals/g, ''))) assert.match(text, /unaudited/i, slug);
  }
});

test('the MCP settings are JSON, and the example score is the one worked by hand', () => {
  for (const text of [MCP_CONFIG, MCP_CONFIG_LOCAL]) assert.ok(JSON.parse(text).mcpServers.sleet.command);
  const r = scoreVersion(SCORE_EXAMPLE);
  assert.equal(r.workings.changes[0].value, 0.9995); // 1 - 1 * 50% * 0.1%
  assert.equal(r.workings.hours.at(-1)[1], 1.049475); // 0.9995 * 1.05
  assert.deepEqual([r.netBps, r.worstBps, r.score], [495, 5, null]);
});

test('the code samples run', { skip }, async (t) => {
  let c;
  let dir;
  before(async () => {
    c = await startChain();
    dir = fs.mkdtempSync(path.join(root, 'node_modules', '.docs-samples-')); // inside the repo, so `viem` is found
  });
  after(() => { c?.stop(); if (dir) fs.rmSync(dir, { recursive: true, force: true }); });
  const run = (name, code, env = {}) => {
    const file = path.join(dir, name);
    fs.writeFileSync(file, code);
    return runNode([file], { VAULT: c.vault, AGENT: c.agent.address, PAY_TO: c.shop.address, AMOUNT: '0.001', RPC_URL: c.url, ...env });
  };

  await t.test('look.mjs', async () => {
    const { code, out, err } = await run('look.mjs', LOOK);
    assert.equal(code, 0, err);
    assert.match(out, /Phase: thaw\nMost in one spend now: 0\.01 ETH\nVerdict: ok/);
  });
  await t.test('the .env file, with its comments, is read by node --env-file', async () => {
    const file = path.join(dir, 'example.env');
    const values = { VAULT: c.vault, AGENT: c.agent.address, PAY_TO: c.shop.address, AGENT_KEY: c.agentKey };
    fs.writeFileSync(file, ENV_FILE.replace(/^(\w+)=0x\.\.\./gm, (_, name) => `${name}=${values[name]}`));
    const { code, out, err } = await runNode([`--env-file=${file}`, path.join(dir, 'look.mjs')], { RPC_URL: c.url });
    assert.equal(code, 0, err);
    assert.match(out, /Verdict: ok/);
  });
  await t.test('spend.mjs pays, stops when the vault would refuse, and wants the key from the environment', async () => {
    const before = await c.client.getBalance({ address: c.shop.address });
    const { code, out, err } = await run('spend.mjs', SPEND, { AGENT_KEY: c.agentKey });
    assert.equal(code, 0, err);
    assert.match(out, /^Spent\. Transaction: 0x/);
    assert.equal(await c.client.getBalance({ address: c.shop.address }) - before, parseEther('0.001'));
    const much = await run('spend.mjs', SPEND, { AGENT_KEY: c.agentKey, AMOUNT: '0.02' });
    assert.equal(much.code, 1);
    assert.match(much.out, /Verdict number: 7/);
    assert.match((await run('spend.mjs', SPEND)).err, /Set AGENT_KEY/);
  });
  await t.test('log-flake.mjs', async () => {
    const { code, out, err } = await run('log-flake.mjs', flakeSample(c.registry), {
      AGENT_ID: '1', SYMBOL: 'NVDA', WEIGHT_BPS: '2500', PRICE: '181.25', REASON: 'Example reason', AGENT_KEY: c.agentKey,
    });
    assert.equal(code, 0, err);
    assert.match(out, /^Flake 1n logged/);
  });
  await t.test('check-setup.mjs', async () => {
    const { code, out, err } = await run('check-setup.mjs', setupSample(c));
    assert.equal(code, 0, err);
    assert.match(out, /this clock: true\n.*: 0\.05\n.*: 66n\n/);
    assert.ok(out.includes(c.owner.address));
  });
});
