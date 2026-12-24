import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSource, findPrice, HOUR, isFar, missing, scoreVersion } from '../lib/server/scores.js';
import { ageWords, notes, percent, priceText } from '../lib/record.js';
import { fingerprint, linkProblem, safeLink, textProblem } from '../lib/registry-forms.js';

const T0 = 1_800_000_000; // a full hour
const DAY = 24 * HOUR;
/** Prices for `hours` hours: `of(i)` is the price at the end of hour i. */
const line = (hours, of) => Object.fromEntries(Array.from({ length: hours + 1 }, (_, i) => [T0 + i * HOUR, of(i)]));
const flake = (idx, hour, symbol, weightBps, seen) => ({ idx, at: T0 + hour * HOUR + 60, symbol, weightBps, seen });
const same = (count, symbol, weight, seen) => Array.from({ length: count }, (_, i) => flake(i, i, symbol, weight, seen));

test('a flat agent loses only the cost of getting in', () => {
  const hours = 8 * 24;
  const r = scoreVersion({ flakes: same(5, 'NVDA', 5000, 100), prices: { NVDA: line(hours, () => 100), SP500: line(hours, (i) => 5000 + (50 * i) / hours) }, to: T0 + hours * HOUR });
  // half of 1 moved once at 0.10%: 1 - 0.0005
  assert.equal(r.netBps, -5);
  assert.equal(r.worstBps, 5);
  assert.equal(r.indexBps, 100);
  assert.equal(r.score, -0.05); // -0.0005 over the 1% floor
  assert.equal(r.workings.hours.length, hours + 1);
  assert.equal(r.workings.changes[1].cost, 0); // asking for the share it already has moves nothing
});

test('an agent that wins', () => {
  const hours = 8 * 24;
  const r = scoreVersion({ flakes: same(5, 'NVDA', 10000, 100), prices: { NVDA: line(hours, (i) => (i < 10 ? 100 : 110)), SP500: line(hours, () => 5000) }, to: T0 + hours * HOUR });
  // 0.999 x 1.1 = 1.0989
  assert.equal(r.netBps, 989);
  assert.equal(r.worstBps, 10);
  assert.equal(r.score, 9.89);
});

test('an agent that falls and recovers keeps its worst fall', () => {
  const hours = 8 * 24;
  const r = scoreVersion({ flakes: same(5, 'NVDA', 10000, 100), prices: { NVDA: line(hours, (i) => (i > 9 && i < 20 ? 80 : 100)), SP500: line(hours, () => 5000) }, to: T0 + hours * HOUR });
  // down to 0.999 x 0.8 = 0.7992 from the peak of 1, then back to 0.999
  assert.equal(r.netBps, -10);
  assert.equal(r.worstBps, 2008);
  assert.equal(r.score, -0.005);
});

test('shares over 100%: the newest is cut, and selling makes room', () => {
  const prices = { A: line(6, () => 10), B: line(6, () => 20), SP500: line(6, () => 5000) };
  const flakes = [flake(0, 0, 'A', 7000, 10), flake(1, 1, 'B', 5000, 20), flake(2, 2, 'A', 2000, 10), flake(3, 3, 'B', 5000, 20)];
  const { workings } = scoreVersion({ flakes, prices, to: T0 + 6 * HOUR });
  assert.deepEqual(workings.changes.map((c) => [c.wanted, c.share]), [[7000, 7000], [5000, 3000], [2000, 2000], [5000, 5000]]);
  // 0.7, 0.3, 0.5 and 0.2 of the value moved, each at 0.10%
  assert.equal(workings.changes.at(-1).value, Number((0.9993 * 0.9997 * 0.9995 * 0.9998).toFixed(8)));
});

test('a missing price leaves the flake out and says so', () => {
  const hours = 8 * 24;
  const flakes = [...same(4, 'NVDA', 0, 100), flake(4, 4, 'NVDA', 10000, null)];
  const r = scoreVersion({ flakes, prices: { NVDA: line(hours, (i) => 100 + i), SP500: line(hours, () => 5000) }, to: T0 + hours * HOUR });
  assert.equal(r.netBps, 0);
  assert.equal(r.workings.waiting, 1);
  assert.equal(r.score, null); // four priced flakes are not five
  assert.deepEqual(missing({ days: r.days, priced: r.workings.priced }), { days: 0, flakes: 1 });
  assert.deepEqual(notes({ needs: { days: 0, flakes: 1 }, waiting: 1, score: null }), ['No score yet: needs 1 more priced flake.', 'Waiting for a price: 1 flake is left out.']);
});

test('the found price counts from its minute, and a hole in the hours loses nothing', () => {
  // in at 100 during hour 0, the hour closes at 110, hour 2 has no price, hour 3 closes at 121
  const prices = { NVDA: { [T0 + HOUR]: 110, [T0 + 3 * HOUR]: 121 }, SP500: {} };
  const r = scoreVersion({ flakes: [flake(0, 0, 'NVDA', 10000, 100)], prices, to: T0 + 3 * HOUR });
  assert.deepEqual(r.workings.hours.map((h) => h[1]), [1, 1.0989, 1.0989, 1.20879]);
  assert.equal(r.indexBps, null);
});

test('only the last 30 days count, with earlier shares carried in at no cost', () => {
  const hours = 40 * 24;
  const r = scoreVersion({ flakes: [flake(0, 0, 'NVDA', 10000, 50)], prices: { NVDA: line(hours, (i) => (i < 11 * 24 ? 100 : 105)), SP500: line(hours, () => 5000) }, to: T0 + hours * HOUR });
  assert.equal(r.workings.from, T0 + 10 * DAY);
  assert.equal(r.netBps, 500);
  assert.equal(r.workings.changes.length, 0);
  assert.equal(Math.round(r.days), 40);
});

test('nothing logged before the last full hour gives no record', () => {
  assert.equal(scoreVersion({ flakes: [flake(0, 1, 'NVDA', 1, 1)], prices: {}, to: T0 + HOUR }), null);
});

test('the price comes from 1m, then 15m, then 1h, and never from an open candle', async () => {
  const at = T0 + 125;
  const has = (...sizes) => async (_, size) => (sizes.includes(size) ? '139.9' : null);
  const ask = (candle, now) => findPrice({ symbol: 'NVDA', at }, candle, now);
  assert.deepEqual(await ask(has('1m', '15m'), T0 + DAY), { seenE8: 13_990_000_000n, candle: '1m' });
  assert.equal((await ask(has('15m', '1h'), T0 + DAY)).candle, '15m');
  assert.equal((await ask(has('1h'), T0 + DAY)).candle, '1h');
  assert.equal(await ask(has(), T0 + DAY), null);
  assert.equal(await ask(has('1m'), T0 + 150), null);
  assert.equal(await ask(has('15m'), T0 + 800), null);
});

test('Hyperliquid answers are checked before they are used', async () => {
  const reply = (body, ok = true) => createSource(async () => ({ ok, status: 500, json: async () => body }));
  const candle = { t: T0 * 1000, c: '10.5' };
  assert.equal(await reply([candle]).candle('NVDA', '1m', T0), '10.5');
  assert.equal(await reply([{ ...candle, t: 1 }]).candle('NVDA', '1m', T0), null);
  assert.deepEqual(await reply([candle]).hours('NVDA', T0, T0 + HOUR), { [T0 + HOUR]: 10.5 });
  await assert.rejects(reply([{ ...candle, c: '-1' }]).candle('NVDA', '1m', T0));
  await assert.rejects(reply(null, false).candle('NOPE', '1m', T0), /answered 500/);
  assert.deepEqual(await reply([{ universe: [{ name: 'xyz:NVDA' }] }, []]).symbols(), ['NVDA']);
});

test('a declared price more than 1.5% away is flagged', () => {
  assert.equal(isFar(10150n, 10000n), false);
  assert.equal(isFar(10151n, 10000n), true);
  assert.equal(isFar(9849n, 10000n), true);
});

test('the words and forms around a record', () => {
  assert.deepEqual(notes({ needs: { days: 7, flakes: 5 }, waiting: 0, score: null, retired: true }), ['Retired.', 'It ended without a score.']);
  assert.equal(percent(-5), '−0.05%');
  assert.equal(percent(null), 'not yet');
  assert.equal(priceText('13990000000'), '139.90');
  assert.equal(priceText('1'), '0.00000001');
  assert.match(ageWords({ block: null, lagMinutes: null }), /Nothing has been read/);
  assert.match(ageWords({ block: '5', lagMinutes: 1 }), /block 5, 1 minute ago/);
  assert.equal(textProblem('é'.repeat(24), 48), null);
  assert.match(textProblem('é'.repeat(25), 48), /50 bytes/);
  assert.equal(linkProblem(''), null);
  assert.match(linkProblem('javascript:alert(1)'), /https/);
  assert.equal(safeLink('http://a.example'), null);
  assert.equal(fingerprint('abc'), '0x4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45');
  assert.notEqual(fingerprint('abc'), fingerprint('abc\n'));
});
