// Geometry for the page opening. Pure functions, seeded, so the same screen always breaks the same way.

export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NODES = [9, 5, 3, 1]; // side branches per stem at each level; the fifth level is a bare needle

/** How far the ferns reach from their corners, as a share of the half diagonal. */
export const FERN_REACH = 0.7;

/** Ice ferns from the four corners. Returns five lists of [x1, y1, x2, y2], thickest level first. */
export function ferns(W, H, random) {
  const levels = [[], [], [], [], []];
  const between = (a, b) => a + random() * (b - a);

  const grow = (x, y, angle, length, level) => {
    const nodes = NODES[level] ?? 0;
    const step = length / (nodes + 1);
    const bend = between(-0.02, 0.02);
    for (let i = 0; i <= nodes; i++) {
      const nx = x + Math.cos(angle) * step;
      const ny = y + Math.sin(angle) * step;
      levels[level].push([x, y, nx, ny]);
      x = nx;
      y = ny;
      angle += bend;
      if (i === nodes) break;
      const side = length * 0.4 * (1 - i / (nodes + 1)) * between(0.8, 1.1);
      if (side < 8) continue;
      for (const s of [-1, 1]) grow(x, y, angle + (s * between(55, 65) * Math.PI) / 180, side, level + 1);
    }
  };

  const reach = Math.hypot(W, H) / 2;
  for (const [x, y] of [[0, 0], [W, 0], [W, H], [0, H]]) {
    const inward = Math.atan2(H / 2 - y, W / 2 - x);
    grow(x, y, inward, reach * 0.66, 0);
    for (const s of [-1, 1]) grow(x, y, inward + s * between(0.36, 0.46), reach * between(0.44, 0.54), 0);
  }
  return levels;
}

const RINGS = [0.13, 0.33, 0.62];

/** Cuts a polygon down to the W by H screen, one edge at a time. */
function clip(points, W, H) {
  for (const [axis, limit, sign] of [[0, 0, 1], [0, W, -1], [1, 0, 1], [1, H, -1]]) {
    const depth = (p) => (p[axis] - limit) * sign;
    const kept = [];
    points.forEach((p, i) => {
      const prev = points[(i + points.length - 1) % points.length];
      if (depth(p) >= 0 !== depth(prev) >= 0) {
        const t = depth(prev) / (depth(prev) - depth(p));
        kept.push([prev[0] + (p[0] - prev[0]) * t, prev[1] + (p[1] - prev[1]) * t]);
      }
      if (depth(p) >= 0) kept.push(p);
    });
    points = kept;
  }
  return points;
}

/**
 * Cracks from the centre. `rays` and `rings` are the lines to draw, `shards` are the polygons
 * they enclose: { points, cx, cy, far } where far is 0 at the centre and 1 at the corners.
 */
export function shatter(W, H, random) {
  const cx = W / 2;
  const cy = H / 2;
  const corner = Math.hypot(cx, cy);
  const R = corner * 1.25; // the straight outer edges must still clear the corners
  const between = (a, b) => a + random() * (b - a);
  const count = 11 + Math.floor(random() * 4);
  const turn = (Math.PI * 2) / count;
  const start = random() * turn;

  // each ray is four runs of points, split where the rings cross it
  const runs = Array.from({ length: count }, (_, i) => {
    const angle = start + turn * (i + between(-0.16, 0.16));
    const at = (r, kink) => {
      const off = r * between(-kink, kink);
      return [cx + Math.cos(angle) * r - Math.sin(angle) * off, cy + Math.sin(angle) * r + Math.cos(angle) * off];
    };
    const stops = [[cx, cy], ...RINGS.map((r) => at(R * r * between(0.86, 1.14), 0.03)), at(R, 0)];
    return stops.slice(1).map((to, k) => {
      const from = stops[k];
      const mid = (Math.hypot(from[0] - cx, from[1] - cy) + Math.hypot(to[0] - cx, to[1] - cy)) / 2;
      return [from, at(mid, 0.04), to];
    });
  });

  const rings = RINGS.map(() => []);
  const shards = [];
  for (let i = 0; i < count; i++) {
    const a = runs[i];
    const b = runs[(i + 1) % count];
    for (let k = 0; k < a.length; k++) {
      if (k < RINGS.length) rings[k].push([a[k][2], b[k][2]]);
      let points = [...a[k], ...[...b[k]].reverse()];
      if (k === 0) points.pop(); // both runs start at the centre
      points = clip(points, W, H);
      if (points.length < 3) continue; // wholly off screen
      const x = points.reduce((n, p) => n + p[0], 0) / points.length;
      const y = points.reduce((n, p) => n + p[1], 0) / points.length;
      shards.push({ points, cx: x, cy: y, far: Math.min(1, Math.hypot(x - cx, y - cy) / corner) });
    }
  }
  return { cx, cy, R, rays: runs.map((r) => [r[0][0], ...r.flatMap((run) => run.slice(1))]), rings, shards };
}
