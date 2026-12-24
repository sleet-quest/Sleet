// The 3D scenes, checked without a browser: their facets, their still pictures and the words next to them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { lagWords, lightWords, statusWords } from '../lib/city-words.js';
import { phaseAt } from '../lib/market/clock.js';
import { COLUMNS } from '../lib/site-footer.js';
import { BASE, blockStill, ICE_BLOCK, slab } from '../lib/stage/block.js';
import { chainStill } from '../lib/stage/chain.js';
import { CITY, cityStill, count, LIT } from '../lib/stage/city.js';
import { box, volume } from '../lib/stage/solid.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`);
const at = (iso) => Date.parse(iso) / 1000;

test('solids are closed and face outward, also after a cut', () => {
  near(volume(box([0, 0, 0], [1, 2, 3], '#ffffff')) / 6, 6);
  const whole = volume(ICE_BLOCK);
  assert.ok(whole > 0);
  for (const share of [0.2, 0.5, 0.8]) near(volume(slab(ICE_BLOCK, 0, share)) + volume(slab(ICE_BLOCK, share, 1)), whole);
});

test('a slice is as thick as the spend', () => {
  const xs = slab(ICE_BLOCK, 0.25, 0.5).flatMap(([, ...points]) => points.map((p) => p[0]));
  near(Math.max(...xs) - Math.min(...xs), 0.25 * 2 * (0.95 + 0.03));
});

test('the block fills its frame at every limit and stands on a plinth hardly wider than itself', () => {
  const wide = (faces) => Math.max(...faces.flatMap(([, ...points]) => points.map((p) => Math.abs(p[0]))));
  assert.ok(wide(BASE) <= 1.15 * wide(ICE_BLOCK));
  const picture = (high) => blockStill({ high, open: high, wide: 1, frost: 0 }, 1200, 380);
  const top = (paths) => Math.min(...paths.flatMap(({ d }) => [...d.matchAll(/[ML]\S+ (-?[\d.]+)/g)].map((m) => Number(m[1])))) / 380;
  assert.ok(top(picture(0.4)) > 0.2 && top(picture(0.4)) < 0.32, String(top(picture(0.4))));
  assert.ok(top(picture(1)) > 0.01, String(top(picture(1))));
  assert.ok(picture(0.02).length > blockStill({ high: 0, open: 0.02, wide: 1, frost: 0 }, 1200, 380).length);
});

test('no window is red', () => {
  const fills = [0, 1, 2].flatMap((phase) => cityStill(phase, 600, 180)).map((p) => p.fill);
  assert.ok(!fills.includes('#561703') && fills.includes('#1b2c36'));
});

test('the city stays under 60,000 triangles and its lights follow the phase', () => {
  assert.ok(count() < 60_000, String(count()));
  const windows = CITY.flatMap((t) => t.windows);
  const lit = LIT.map((share) => windows.filter((w) => w.roll < share).length / windows.length);
  assert.ok(lit[0] > 0.8 && lit[1] < 0.15 && lit[1] > 0.05 && lit[2] < 0.03, lit.join());
});

test('the still pictures hold no broken numbers', () => {
  const all = [
    blockStill({ high: 0.4, open: 0.4, wide: 0.6, frost: 0 }, 900, 380), blockStill({ high: 0, open: 0.4, wide: 1, frost: 0.95 }, 900, 380),
    blockStill({ high: 0.4, open: 0.4, wide: 0, frost: 0 }, 900, 380), chainStill(false, 1240, 430), chainStill(true, 1240, 430), cityStill(0, 1800, 540),
  ];
  for (const paths of all) {
    assert.ok(paths.length > 20);
    for (const { d, fill, stroke } of paths) assert.doesNotMatch(`${d}${fill}${stroke}`, /NaN|Infinity/);
  }
  for (const name of ['open', 'night', 'weekend']) assert.ok(fs.existsSync(new URL(`../public/city-${name}.webp`, import.meta.url)));
});

test('the words by the city', () => {
  const [open, night, weekend] = ['2026-12-29T15:30:00Z', '2026-12-30T03:00:00Z', '2026-12-26T17:00:00Z'].map(at);
  assert.deepEqual([open, night, weekend].map((t) => phaseAt(t).phase), [0, 1, 2]);
  assert.equal(lightWords(open), 'New York is open. The lights are on.');
  assert.equal(lightWords(night), 'New York is shut until 9:30. The lights are out.');
  assert.equal(lightWords(weekend), 'New York is shut until Monday 9:30. The lights are out.');
  assert.match(lightWords(at('2090-01-01T00:00:00Z')), /calendar does not reach/);
  assert.deepEqual(statusWords(open), { market: 'open', next: 'closing, Tuesday 4:00 pm New York time, in 05:30:00' });
  assert.equal(lagWords({ lagMinutes: 0 }), 'less than a minute behind the chain');
  assert.equal(lagWords({ lagMinutes: 1 }), '1 minute behind the chain');
  assert.equal(lagWords({ lagMinutes: 180 }), '3 hours behind the chain');
  for (const bad of [null, {}, { lagMinutes: null }, { lagMinutes: '<b>' }]) assert.equal(lagWords(bad), null);
});

test('every footer link points at a page and an anchor that exist', () => {
  const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
  for (const [name, href] of COLUMNS.flatMap((c) => c.links)) {
    if (href.startsWith('https://')) continue;
    const [path, id] = href.split('#');
    const page = read(`app${path === '/' ? '' : path}/page.jsx`);
    if (id) assert.match(path === '/' ? read('components/scenes/Features.jsx') : page, new RegExp(`id="${id}"`), name);
  }
});
