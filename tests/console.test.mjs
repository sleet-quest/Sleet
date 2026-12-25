// The app's functions: their order, what each one waits for, and the ice passage into the app. No browser needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { after, FUNCTIONS, isFunction, missing, nextUp, onward, pageOf, standing, urlFor } from '../lib/console/functions.js';
import { createFlight, drawTunnel, LEAST, ring } from '../lib/enter/tunnel.js';

const facts = (wallet, vault = false, funded = false, agent = false) => ({ wallet, vault, funded, agent });

test('ten functions, each once, set-up first', () => {
  assert.equal(new Set(FUNCTIONS.map((f) => f.id)).size, 10);
  assert.deepEqual(FUNCTIONS.map((f) => Boolean(f.setup)), [true, true, true, true, ...Array(6).fill(false)]);
  assert.ok(isFunction('deposit') && !isFunction('') && !isFunction(null) && !isFunction('constructor'));
});

test('the set-up goes forward one step at a time', () => {
  assert.equal(nextUp(facts('none')), 'wallet');
  assert.equal(nextUp(facts('ok')), 'vault');
  assert.equal(nextUp(facts('ok', true)), 'deposit');
  assert.equal(nextUp(facts('ok', true, true)), 'agent');
  assert.equal(nextUp(facts('ok', true, true, true)), null);
});

test('a function says which one must come first', () => {
  for (const wallet of ['none', 'looking', 'wrong']) assert.equal(missing('deposit', facts(wallet)), 'wallet');
  assert.equal(missing('deposit', facts('ok')), 'vault');
  assert.equal(missing('register', facts('ok')), null);
  assert.equal(missing('wallet', facts('none')), null);
  assert.equal(missing('history', facts('none', true)), null, 'anybody may read a vault');
  assert.equal(standing('withdraw', facts('ok')), 'wait');
  assert.equal(standing('withdraw', facts('ok', true)), 'open');
  assert.equal(standing('vault', facts('ok')), 'next');
  assert.equal(standing('vault', facts('ok', true)), 'done');
});

test('what comes after a finished function', () => {
  assert.equal(onward('vault', facts('ok', true)), 'deposit');
  assert.equal(onward('wallet', facts('ok', true, true)), 'agent', 'steps that are done are skipped');
  assert.equal(onward('agent', facts('ok', true, false, true)), 'agents', 'it never sends anybody back');
  assert.equal(after('paper'), null);
});

test('the open function is in the address and leaves the rest of it alone', () => {
  assert.equal(urlFor('https://x.y/app?perDay=1', 'agent'), '/app?perDay=1&do=agent');
  assert.equal(urlFor('https://x.y/app/vault/0x1?do=agent', null), '/app/vault/0x1');
});

test('pages of a list', () => {
  const list = [1, 2, 3, 4, 5];
  assert.deepEqual(pageOf(list, 1, 2), { now: 1, pages: 3, rows: [3, 4] });
  assert.deepEqual(pageOf(list, 9, 2), { now: 2, pages: 3, rows: [5] });
  assert.deepEqual(pageOf([], 0, 3), { now: 0, pages: 1, rows: [] });
});

/** A canvas that only checks what it is told. */
function paper() {
  const seen = { fills: new Set(), points: 0 };
  const point = (...v) => { seen.points += 1; for (const n of v) assert.ok(Number.isFinite(n), String(n)); };
  const g = new Proxy({}, {
    get: (_, key) => ({ moveTo: point, lineTo: point, fillRect: point, clearRect: point })[key] ?? (() => {}),
    set: (_, key, value) => { if (key === 'fillStyle') seen.fills.add(value); return true; },
  });
  return { g, seen };
}

test('the passage is the same on every visit and made of sound numbers', () => {
  assert.deepEqual(ring(7), ring(7));
  const { g, seen } = paper();
  for (const z of [0, 3.999, 40.35, 1234.5]) drawTunnel(g, { w: 390, h: 664, z });
  assert.ok(seen.points > 1000);
  for (const colour of seen.fills) assert.match(colour, /^#[0-9a-f]{6}$/);
});

test('the flight waits for the page, and ends soon after it is there', () => {
  const { g } = paper();
  const waiting = createFlight(g, { w: 1440, h: 810, from: { x: 1300, y: 34 } });
  for (let t = 0; t < 6; t += 1 / 60) assert.equal(waiting.frame(t, false), false);
  const quick = createFlight(g, { w: 1440, h: 810, from: { x: 1300, y: 34 } });
  let t = 0;
  while (!quick.frame(t, true)) { t += 1 / 60; assert.ok(t < 3); }
  assert.ok(t > LEAST && t < 1.5, String(t));
});
