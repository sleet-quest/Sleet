import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drop, follow } from '../lib/motion.js';
import { countdown, marketWords, newYork, normalDay, timeWords, weekendAfter } from '../lib/market/words.js';
import { phaseAt } from '../lib/market/clock.js';
import { createPrices, SYMBOLS } from '../lib/server/prices.js';
import calendar from '../data/sessions.json' with { type: 'json' };

const utc = (text) => Date.parse(text) / 1000;

test('the spring settles without overshoot at any frame rate', () => {
  for (const dt of [1 / 240, 1 / 60, 1 / 20]) {
    const s = { x: 0, v: 0 };
    for (let t = 0; t < 1; t += dt) {
      follow(s, 1, 0.12, dt);
      assert.ok(s.x <= 1 + 1e-9);
    }
    assert.ok(Math.abs(s.x - 1) < 1e-3);
  }
});

test('a dropped piece hits once, bounces once, and rests on the floor', () => {
  const s = { x: 120, v: 0, bounced: false };
  let hits = 0;
  let top = 0;
  for (let i = 0; i < 120; i++) {
    if (drop(s, 1 / 60)) hits++;
    assert.ok(s.x >= 0);
    if (hits) top = Math.max(top, s.x);
  }
  assert.equal(hits, 1);
  assert.ok(top > 4 && top < 30);
  assert.deepEqual([s.x, s.v], [0, 0]);
});

test('market words follow the calendar', () => {
  assert.equal(marketWords(utc('2026-12-23T17:00:00Z')).market, 'open');
  assert.equal(marketWords(utc('2026-12-24T02:00:00Z')).market, 'shut for the night');
  assert.equal(marketWords(utc('2026-12-25T17:00:00Z')).market, 'shut until Monday');
  assert.equal(marketWords(utc('2026-12-25T17:00:00Z')).weather, 'deep freeze');
  for (const t of [calendar.opens[0] - 60, calendar.closes.at(-1) + 60]) {
    assert.equal(marketWords(t).known, false);
    assert.equal(marketWords(t).market, 'not on the calendar');
  }
  assert.equal(countdown(17648), '04:54:08');
  assert.deepEqual([0, 720, 1215].map(timeWords), ['12:00 am', '12:00 pm', '8:15 pm']);
});

test('the clock scene always has a real trading day and a real weekend', () => {
  for (let now = calendar.opens[0] - 86400; now < calendar.closes.at(-1); now += 86400) {
    const day = normalDay(now);
    assert.equal(newYork(day.open).minutes, 570);
    assert.equal(newYork(day.close).minutes, 960);
    assert.equal(day.end - day.open, 86400);
    assert.equal(phaseAt(day.close).name, 'frost');
    assert.equal(phaseAt(day.end).name, 'thaw');
    const saturday = weekendAfter(day.open);
    if (saturday === null) continue; // the calendar ends
    assert.equal(newYork(saturday).weekday, 'Saturday');
    for (let m = 0; m <= 1440; m += 15) assert.equal(phaseAt(saturday + m * 60).name, 'deep');
  }
  // the day before Christmas shuts early, so it is not a normal day
  assert.equal(newYork(normalDay(utc('2026-12-26T12:00:00Z')).open).date, 'Wednesday 23 December 2026');
});

const BELL = utc('2026-12-23T21:00:00Z');
function exchange() {
  const state = { at: (BELL + 3600) * 1000, down: false, calls: { meta: 0, candle: 0 }, mark: '136.22' };
  const reply = (body) => ({ ok: true, json: async () => body });
  state.fetch = async (_, { body }) => {
    const ask = JSON.parse(body);
    if (state.down) throw new Error('down');
    if (ask.type === 'candleSnapshot') {
      state.calls.candle++;
      assert.equal(ask.req.startTime, (BELL - 3600) * 1000);
      return reply([{ t: ask.req.startTime, c: '135.14' }]);
    }
    state.calls.meta++;
    const names = ['xyz:GOLD', ...SYMBOLS.map((s) => `xyz:${s}`)];
    return reply([{ universe: names.map((name) => ({ name })) }, names.map((name) => ({ markPx: name === 'xyz:NVDA' ? state.mark : '100' }))]);
  };
  state.get = createPrices({ fetch: state.fetch, now: () => state.at });
  return state;
}
const quiet = async (work) => {
  const { error } = console;
  console.error = () => {};
  try { return await work(); } finally { console.error = error; }
};

test('prices are matched by index and compared with the bell', async () => {
  const x = exchange();
  const { bell, prices } = await x.get();
  assert.equal(bell, BELL);
  assert.deepEqual(prices.map((p) => p.symbol), SYMBOLS);
  assert.deepEqual(prices[1], { symbol: 'NVDA', price: '136.22', change: '0.80' });
});

test('prices are cached for 15 seconds, and each bell is read once', async () => {
  const x = exchange();
  await Promise.all([x.get(), x.get(), x.get()]);
  x.at += 14_000;
  await x.get();
  assert.equal(x.calls.meta, 1);
  x.at += 2_000;
  await x.get();
  assert.deepEqual(x.calls, { meta: 2, candle: SYMBOLS.length });
});

test('the last good prices are kept for ten minutes, then nothing', async () => quiet(async () => {
  const x = exchange();
  const good = await x.get();
  x.down = true;
  x.at += 599_000;
  assert.deepEqual(await x.get(), good);
  x.at += 16_000;
  assert.deepEqual(await x.get(), { at: null, bell: null, prices: [] });
}));

test('a bad price is dropped, never replaced', async () => {
  const x = exchange();
  x.mark = 'NaN';
  assert.equal((await x.get()).prices.some((p) => p.symbol === 'NVDA'), false);
});

test('without a closing bell on the calendar there is no change', async () => {
  const x = exchange();
  x.at = (calendar.opens[0] + 60) * 1000;
  const { bell, prices } = await x.get();
  assert.equal(bell, null);
  assert.equal(prices[1].change, null);
  assert.equal(x.calls.candle, 0);
});
