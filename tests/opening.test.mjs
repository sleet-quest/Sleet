import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ferns, seeded, shatter } from '../lib/opening/ice.js';

const inside = ([x, y], points) => {
  let hit = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
  }
  return hit;
};

test('the glass breaks the same way every time', () => {
  assert.deepEqual(shatter(1440, 900, seeded(7)), shatter(1440, 900, seeded(7)));
  assert.notDeepEqual(shatter(1440, 900, seeded(7)), shatter(1440, 900, seeded(8)));
});

test('shards cover the whole screen once, with 11 to 14 rays', () => {
  for (const [W, H] of [[1440, 900], [820, 1180], [390, 844]]) {
    for (let seed = 1; seed <= 40; seed++) {
      const { rays, shards } = shatter(W, H, seeded(seed));
      assert.ok(rays.length >= 11 && rays.length <= 14);
      assert.ok(shards.length > rays.length * 2);
      for (const [x, y] of shards.flatMap((q) => q.points)) assert.ok(x >= -1e-6 && x <= W + 1e-6 && y >= -1e-6 && y <= H + 1e-6);
      for (let x = 0.5; x < W; x += W / 23) {
        for (let y = 0.5; y < H; y += H / 23) {
          assert.equal(shards.filter((q) => inside([x, y], q.points)).length, 1, `${W}x${H} seed ${seed} at ${x},${y}`);
        }
      }
    }
  }
});

test('ferns have five levels', () => {
  const levels = ferns(1440, 900, seeded(4663));
  assert.equal(levels.length, 5);
  for (const l of levels) assert.ok(l.length > 0);
});
