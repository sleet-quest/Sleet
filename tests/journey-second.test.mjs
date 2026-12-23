import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stringToHex, zeroHash } from 'viem';
import { parseAmount, showAmount } from '../lib/amount.js';
import { MAX_TEXT, parseLimit } from '../lib/assist-parse.js';
import { collectFlakes, comparePrices, difference, readClock, replayRecord } from '../lib/checks.js';
import { draftLink, draftProblems } from '../lib/draft.js';
import { packFlake, replay, symbolText } from '../lib/replay.js';
import { AMOUNT, AT, CHECKS, PHASE, VAULT } from '../lib/storm-example.js';
import { check, scaled } from '../lib/vault-rules.js';
import { VERDICTS } from '../lib/contracts.js';
import { newYork, timeWords } from '../lib/market/words.js';
import { phaseAt } from '../lib/market/clock.js';
import calendar from '../data/sessions.json' with { type: 'json' };

test('amounts are read exactly or not at all', () => {
  assert.equal(parseAmount('0.004'), 4_000_000_000_000_000n);
  assert.equal(parseAmount(' .5 '), 500_000_000_000_000_000n);
  assert.equal(parseAmount('1.'), 10n ** 18n);
  assert.equal(parseAmount('0.000000000000000001'), 1n);
  for (const bad of ['', '.', '0,01', '1e3', '-1', '0x1', '1 000', '0.0000000000000000001', 'abc']) assert.equal(parseAmount(bad), null, bad);
  assert.equal(showAmount(4_000_000_000_000_000n), '0.004');
  assert.equal(showAmount(10n ** 18n), '1.000');
  assert.equal(showAmount(4_500_000_000_000_000n), '0.0045');
});

const read = (text) => parseLimit(text).values;
test('sentences the rules understand', () => {
  const cases = [
    ['Let my agent spend 0.01 ETH a day, half overnight, nothing at weekends, for 30 days', { perDay: '0.01', frostPercent: '50', deepPercent: '0', days: '30' }],
    ['0.002 ETH per spend, 0.01 ETH per day, 0.2 ETH in total', { perSpend: '0.002', perDay: '0.01', lifetime: '0.2' }],
    ['Up to 0.05 eth daily and 0.01 each time for 2 weeks', { perDay: '0.05', perSpend: '0.01', days: '14' }],
    ['total 1 ETH, 25% at night and 10% on weekends', { lifetime: '1', frostPercent: '25', deepPercent: '10' }],
    ['At night 50% and 20% at weekends', { frostPercent: '50', deepPercent: '20' }],
    ['nothing overnight or at weekends', { frostPercent: '0', deepPercent: '0' }],
    ['cut by 30% overnight, stop on holidays', { frostPercent: '70', deepPercent: '0' }],
    ['.5 ether a day for a month', { perDay: '0.5', days: '30' }],
    ['Weekends nothing. Nights a quarter.', { deepPercent: '0', frostPercent: '25' }],
    ['1,000 ETH overall', { lifetime: '1000' }],
    ['half on weekdays', {}],
    ['', {}],
  ];
  for (const [text, want] of cases) assert.deepEqual(read(text), want, text);
});

test('what it cannot place is listed, never guessed', () => {
  const unread = (text) => parseLimit(text).unread;
  assert.deepEqual(unread('spend 0.01 ETH'), ['0.01 ETH']);
  assert.deepEqual(unread('50 USDC a day'), ['50 USDC']);
  assert.deepEqual(unread('$50 a day'), ['$50']);
  assert.deepEqual(unread('0,01 ETH a day'), ['0,01 ETH']);
  assert.deepEqual(unread('150% overnight'), ['150%']);
  assert.deepEqual(unread('-0.01 ETH a day'), ['-0.01 ETH']);
  assert.deepEqual(unread('for 900 days'), ['for 900 days']);
  assert.deepEqual(parseLimit('0.01 ETH a day').missing, ['perSpend', 'lifetime', 'frostPercent', 'deepPercent', 'days']);
  for (const text of ['spend 0.01 ETH', '50 USDC a day', '$50 a day', '-0.01 ETH a day', '0,01 ETH a day']) assert.deepEqual(read(text), {}, text);
});

test('the parts it marks are inside the text and do not overlap', () => {
  const text = 'Let my agent spend 0.01 ETH a day, half overnight, nothing at weekends, for 30 days';
  const { parts } = parseLimit(text);
  assert.deepEqual(parts.map((p) => text.slice(p.start, p.end)), ['0.01 ETH a day', 'half overnight', 'nothing at weekends', 'for 30 days']);
  for (const t of [text, '9'.repeat(500), 'a day '.repeat(100), '0.1 a day 0.2 a day 0.3 total nights half half']) {
    let at = 0;
    for (const p of parseLimit(t).parts) {
      assert.ok(p.start >= at && p.end > p.start && p.end <= MAX_TEXT, t);
      at = p.end;
    }
  }
});

test('a draft is held to the same rules as setPolicy', () => {
  const good = { perSpend: '0.002', perDay: '0.01', lifetime: '0.2', frostPercent: '50', deepPercent: '0', days: '30' };
  const wrong = (over) => draftProblems({ ...good, ...over }).map(([field]) => field);
  assert.deepEqual(wrong({}), []);
  assert.deepEqual(wrong({ lifetime: '' }), ['lifetime']);
  assert.deepEqual(wrong({ perSpend: '0.02' }), ['perSpend']);
  assert.deepEqual(wrong({ perDay: '0.3' }), ['perDay']);
  assert.deepEqual(wrong({ perDay: '0,01' }), ['perDay']);
  assert.deepEqual(wrong({ perSpend: '0' }), ['perSpend']);
  assert.deepEqual(wrong({ lifetime: '9'.repeat(25) }), ['lifetime']);
  assert.deepEqual(wrong({ deepPercent: '60' }), ['deepPercent']);
  assert.deepEqual(wrong({ days: '366' }), ['days']);
  assert.equal(draftLink(good), '/app?perSpend=0.002&perDay=0.01&lifetime=0.2&frostPercent=50&deepPercent=0&days=30');
});

function chain(n) {
  let pack = zeroHash;
  return Array.from({ length: n }, (_, i) => {
    const f = {
      agentId: 7n, version: 2, index: BigInt(i), symbol: stringToHex('NVDA', { size: 32 }), weightBps: 100 * i,
      priceE8: 13_622_000_000n + BigInt(i), reasonHash: zeroHash, at: 1_798_050_000 + i,
    };
    pack = packFlake(pack, f);
    return { ...f, pack };
  });
}

test('a record replays to its snowpack, and any change shows', () => {
  const list = chain(12);
  const want = { pack: list.at(-1).pack, count: 12, broken: null };
  assert.deepEqual(replay(list), want);
  assert.deepEqual(replay([...list].reverse()), want);
  assert.equal(replay(list.filter((_, i) => i !== 5)).broken, 5);
  const edited = list.map((f, i) => (i === 3 ? { ...f, weightBps: 9999 } : f));
  assert.equal(replay(edited).broken, 3);
  assert.notEqual(replay(edited).pack, want.pack);
  assert.deepEqual(replay([]), { pack: zeroHash, count: 0, broken: null });
  assert.equal(symbolText(list[0].symbol), 'NVDA');
  assert.equal(symbolText(stringToHex('<b>', { size: 32 })), 'UNKNOWN');
});

test('the browser checks compare both sides', async () => {
  const flakes = chain(5);
  const spans = [];
  const client = (over) => ({
    getBlock: async () => ({ number: 9_000n, timestamp: BigInt(calendar.opens[0] + 60) }),
    getBlockNumber: async () => 9_000n,
    readContract: async ({ functionName }) => ({ phase: 0, sessionCount: BigInt(calendar.opens.length), snowpack: flakes.at(-1).pack, flakeCount: 5n, ...over })[functionName],
    // refuses wide ranges, as an RPC may
    getContractEvents: async ({ fromBlock, toBlock }) => {
      if (toBlock - fromBlock >= 5_000n) throw new Error('range');
      spans.push([fromBlock, toBlock]);
      return flakes.filter((f) => f.index * 1_700n >= fromBlock && f.index * 1_700n <= toBlock).map((args) => ({ args }));
    },
  });
  assert.equal((await readClock({ client: client() })).ok, true);
  assert.equal((await readClock({ client: client({ phase: 2 }) })).ok, false);
  assert.equal((await readClock({ client: client({ sessionCount: 1n }) })).ok, false);

  const ask = { agentId: 7n, version: 2, from: 0n, at: {} };
  const good = await replayRecord({ ...ask, client: client() });
  assert.equal(good.ok, true);
  spans.forEach(([a], i) => assert.equal(a, i ? spans[i - 1][1] + 1n : 0n)); // no gap, no overlap
  assert.equal((await replayRecord({ ...ask, client: client({ snowpack: zeroHash }) })).ok, false);
  assert.equal((await replayRecord({ ...ask, client: client({ flakeCount: 6n }) })).ok, false);
  assert.equal((await replayRecord({ ...ask, client: client({ flakeCount: 0n }) })).ok, null);

  const down = { getContractEvents: async () => { throw new Error('down'); } };
  await assert.rejects(collectFlakes({ client: down, at: {}, agentId: 1n, version: 1, from: 0n, to: 9n, wanted: 1 }), /down/);
});

test('prices are compared by name, and a missing one is said to be missing', async () => {
  const fetch = async (url) => ({
    ok: true,
    json: async () => (url === '/api/prices'
      ? { at: Date.now() - 4000, prices: [{ symbol: 'NVDA', price: '136.22' }, { symbol: 'TSLA', price: '400.00' }] }
      : [{ universe: [{ name: 'xyz:GOLD' }, { name: 'xyz:NVDA' }] }, [{ markPx: '1' }, { markPx: '136.00' }]]),
  });
  const { rows } = await comparePrices({ fetch });
  assert.deepEqual(rows, [['NVDA', '136.22', '136.00', '0.162%'], ['TSLA', '400.00', 'not listed', 'none']]);
  assert.equal(difference('99', '100'), '−1.000%');
});

test('the example spend is true under the real rules and the real calendar', () => {
  assert.equal(phaseAt(AT).phase, PHASE);
  assert.equal(timeWords(newYork(AT).minutes), '8:15 pm');
  assert.equal(check(VAULT, AMOUNT, PHASE, AT), 0);
  assert.equal(CHECKS.length, VERDICTS.length - 1);
  assert.equal(scaled(VAULT.policy.perSpend, VAULT.policy, PHASE), parseAmount('0.005'));
  assert.equal(scaled(VAULT.policy.perDay, VAULT.policy, PHASE), parseAmount('0.010'));
  assert.equal(VAULT.policy.lifetime, parseAmount('0.200'));
});
