import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { zeroHash } from 'viem';
import { cleanText, explain, judge, readAddress, readAgentId, readAmount, SleetError } from '../src/core.js';
import { duration } from '../src/cli.js';
// the chain fixture lives in the repo, not in the published package
import { runNode, skip, startChain } from '../../../tests/local-chain.mjs';

const BIN = fileURLToPath(new URL('../bin/sleet.js', import.meta.url));

test('amounts are read exactly or refused', () => {
  assert.equal(readAmount('0.01', 18), 10_000_000_000_000_000n);
  assert.equal(readAmount('3', 0), 3n);
  for (const [text, decimals] of [['0.001', 2], ['1e3', 18], ['-1', 18], ['', 18], ['1.', 18], ['.5', 18], ['0x10', 18], [undefined, 18], ['9'.repeat(60), 18]]) {
    assert.throws(() => readAmount(text, decimals), SleetError, String(text));
  }
});

test('a wrong value is never repeated in the error, since it could be a key', () => {
  const secret = `0x${'ab'.repeat(32)}`;
  assert.throws(() => readAddress(secret, 'vault'), (e) => e instanceof SleetError && !e.message.includes('abab'));
  assert.throws(() => readAddress('0x02a95344916a75c3822A6e2618d081f4495EE6DD', 'vault'), SleetError); // wrong checksum
  assert.throws(() => readAgentId('0'), SleetError);
  assert.doesNotMatch(explain(new Error(`https://rpc.example/${secret}`)), /abab|rpc\.example/);
});

test('text from the chain loses control marks and is cut', () => {
  assert.equal(cleanText('a\u001b[31m\n\u202eb'), 'a [31m b');
  assert.equal(cleanText('❄'.repeat(300)).length, 200);
  assert.equal(cleanText(null), '');
});

test('a missing or changed flake is found', () => {
  assert.equal(judge([], { count: 0n, snowpack: zeroHash }).ok, true);
  const lost = judge([], { count: 1n, snowpack: `0x${'11'.repeat(32)}` });
  assert.deepEqual([lost.ok, lost.broken], [false, 0]);
});

test('durations', () => {
  assert.deepEqual([0, 61, 86_400 + 7200, -5].map(duration), ['less than a minute', '1 min', '1 d 2 h', 'less than a minute']);
});

test('usage mistakes end with 1 and one line, no stack trace', async () => {
  const runs = await Promise.all([['nope'], ['status', 'x'], ['check', '1'], ['status', '--what'], ['vault', '0x12'], ['status', '--asset', '0x12']].map((args) => runNode([BIN, ...args])));
  for (const { code, out, err } of runs) {
    assert.equal(code, 1);
    assert.equal(out, '');
    assert.equal(err.trim().split('\n').length, 1, err);
  }
  const help = await runNode([BIN, '--help']);
  assert.equal(help.code, 0);
  assert.match(help.out, /never asks for a key/);
});

test('an RPC that does not answer is one plain sentence, and its address is not shown', async () => {
  const { code, out } = await runNode([BIN, 'status', '--json'], { SLEET_RPC_URL: 'http://127.0.0.1:1/secret-path' });
  assert.equal(code, 1);
  assert.match(JSON.parse(out).error, /did not answer/);
  assert.doesNotMatch(out, /secret-path/);
});

test('against the real contracts on a local chain', { skip }, async (t) => {
  let c;
  before(async () => { c = await startChain(); });
  after(() => c?.stop());
  const sleet = async (...args) => { const r = await runNode([BIN, ...args.map(String)], c.env); return { ...r, json: args.includes('--json') ? JSON.parse(r.out) : null }; };

  await t.test('status', async () => {
    const { code, json } = await sleet('status', '--json');
    assert.equal(code, 0);
    assert.deepEqual([json.phase, json.nextBellIs, json.nextBell], ['thaw', 'closing', '2026-12-28T21:00:00.000Z']);
  });
  await t.test('vault, with a token that has no symbol and no decimals', async () => {
    const { code, json } = await sleet('vault', c.vault, '--json');
    assert.equal(code, 0);
    assert.equal(json.balanceWei, '50000000000000000');
    const [agent] = json.agents;
    assert.deepEqual([agent.agent, agent.recipients], [c.agent.address, [c.shop.address]]);
    assert.deepEqual(agent.limits.map((l) => [l.symbol, l.decimals, l.availableUnits]), [['ETH', 18, '10000000000000000'], [null, null, '0']]);
    const words = await sleet('vault', c.vault);
    assert.match(words.out, /Can spend now, in one go: 0\.01 ETH/);
    assert.match(words.out, /0 of the smallest unit of “unnamed”/);
  });
  await t.test('an address the factory does not know', async () => {
    const { code, err } = await sleet('vault', c.factory);
    assert.equal(code, 1);
    assert.match(err, /not a Sleet vault/);
  });
  await t.test('check says yes with 0 and no with 1', async () => {
    const ask = (to, amount, ...more) => sleet('check', c.vault, c.agent.address, to, amount, '--json', ...more);
    const [yes, much, stranger, zero, token] = await Promise.all([
      ask(c.shop.address, '0.01'), ask(c.shop.address, '0.011'), ask(c.idle.address, '0.01'), ask(c.shop.address, '0'), ask(c.shop.address, '1', '--asset', c.token),
    ]);
    assert.deepEqual([yes.code, yes.json.verdict], [0, 'ok']);
    assert.deepEqual([much.code, much.json.verdict], [1, 'over_spend_limit']);
    assert.deepEqual([stranger.code, stranger.json.verdict], [1, 'recipient_not_allowed']);
    assert.deepEqual([zero.code, zero.json.verdict], [1, 'zero_amount']);
    assert.match(token.json.error, /how many decimals/);
  });
  await t.test('verify rebuilds every version', async () => {
    const { code, json } = await sleet('verify', 1, '--json');
    assert.equal(code, 0);
    assert.deepEqual(json.versions.map((v) => [v.version, v.ok, v.flakes]), [[1, true, '2'], [2, true, '1']]);
    assert.equal(json.versions[0].rebuilt, await c.read('SleetRegistry', c.registry, 'snowpack', [1n, 1]));
    assert.match((await sleet('verify', 2)).err, /no agent with this number/);
  });
  await t.test('verify notices when events are missing', async () => {
    // the scan starts after the newest block, so it finds nothing
    const { code, out } = await runNode([BIN, 'verify', '1', '--json'], { ...c.env, SLEET_START_BLOCK: '999999' });
    const json = JSON.parse(out);
    assert.equal(code, 1);
    assert.deepEqual(json.versions.map((v) => v.firstBroken), [0, 0]);
  });
  await t.test('at night the same spend is refused', async () => {
    await c.goTo('2026-12-28T22:00:00Z');
    const { code, json } = await sleet('check', c.vault, c.agent.address, c.shop.address, '0.01', '--json');
    assert.deepEqual([code, json.verdict, json.phase], [1, 'over_spend_limit', 'frost']);
  });
});
