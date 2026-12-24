// Low-poly solids as plain lists of facets, [colour, a, b, c], like lib/crystal/geometry.js.
// No three.js here: the WebGL scenes, the still pictures and the tests all read the same facets.
// Facets run counter-clockwise seen from outside.

export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a) => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const between = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** The same numbers on every visit, so the picture and the scene agree. */
export function dice(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A closed solid through `rings` from bottom to top, each a list of the same number of points, counter-clockwise from above.
 *  `paint(r, i, k)` colours side facet k of piece i above ring r; r is the last ring for the lid and one more for the floor. */
export function loft(rings, paint, { bottom = true, top = true } = {}) {
  const faces = [];
  const n = rings[0].length;
  for (let r = 0; r < rings.length - 1; r++) {
    for (let i = 0; i < n; i++) {
      const [a, b] = [rings[r][i], rings[r][(i + 1) % n]];
      const [c, d] = [rings[r + 1][(i + 1) % n], rings[r + 1][i]];
      const turn = (i + r) % 2; // the diagonals alternate, so the facets do not read as a grid
      faces.push(turn ? [paint(r, i, 0), a, b, c] : [paint(r, i, 0), a, b, d]);
      faces.push(turn ? [paint(r, i, 1), a, c, d] : [paint(r, i, 1), b, c, d]);
    }
  }
  const lid = (ring, up) => {
    for (let i = 1; i < n - 1; i++) faces.push([paint(up ? rings.length - 1 : rings.length, i, 0), ring[0], ...(up ? [ring[i], ring[i + 1]] : [ring[i + 1], ring[i]])]);
  };
  if (bottom) lid(rings[0], false);
  if (top) lid(rings.at(-1), true);
  return faces;
}

/** A ring of `n` points; `at(angle, i)` gives the radius. Counter-clockwise from above. */
export const ring = (n, y, at, x = 0, z = 0, turn = 0) => Array.from({ length: n }, (_, i) => {
  const a = turn + (i / n) * Math.PI * 2;
  const r = typeof at === 'function' ? at(a, i) : at;
  return [x + Math.cos(a) * r, y, z - Math.sin(a) * r];
});

/** The part of a solid where dot(n, p) <= d. The cut is closed with flat facets of colour `cap`, or left open without one. */
export function clip(faces, n, d, cap) {
  const out = [];
  const rim = [];
  for (const [colour, ...tri] of faces) {
    const h = tri.map((p) => dot(n, p) - d);
    if (h.every((v) => v <= 1e-9)) { out.push([colour, ...tri]); continue; }
    if (h.every((v) => v >= -1e-9)) continue;
    const kept = [];
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3;
      if (h[i] <= 0) kept.push(tri[i]);
      if ((h[i] < 0 && h[j] > 0) || (h[i] > 0 && h[j] < 0)) {
        const p = between(tri[i], tri[j], h[i] / (h[i] - h[j]));
        kept.push(p);
        rim.push(p);
      }
    }
    for (let i = 1; i < kept.length - 1; i++) out.push([colour, kept[0], kept[i], kept[i + 1]]);
  }
  if (cap && rim.length > 2) {
    const mid = rim.reduce((m, p) => m.map((v, i) => v + p[i] / rim.length), [0, 0, 0]);
    const u = unit(cross(n, Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
    const v = cross(n, u);
    const angle = (p) => Math.atan2(dot(sub(p, mid), v), dot(sub(p, mid), u));
    const round = rim.map((p) => [angle(p), p]).sort((a, b) => a[0] - b[0]);
    const line = round.filter(([a], i) => !i || a - round[i - 1][0] > 1e-6).map(([, p]) => p);
    for (let i = 0; i < line.length; i++) out.push([cap, mid, line[i], line[(i + 1) % line.length]]);
  }
  return out;
}

export const move = (faces, fn) => faces.map(([colour, ...tri]) => [colour, ...tri.map(fn)]);
/** Turn round y, then round z, then shift. The same order as a three.js Group with rotation order ZYX. */
export const placed = (faces, { x = 0, y = 0, z = 0, turn = 0, lean = 0, sx = 1, sy = 1, sz = 1 }) => {
  const [c, s, cl, sl] = [Math.cos(turn), Math.sin(turn), Math.cos(lean), Math.sin(lean)];
  return move(faces, ([a, b, d]) => {
    const [px, py, pz] = [a * sx, b * sy, d * sz];
    const [qx, qz] = [px * c + pz * s, pz * c - px * s];
    return [x + qx * cl - py * sl, y + qx * sl + py * cl, z + qz];
  });
};
export const box = ([x0, y0, z0], [x1, y1, z1], colour) => loft(
  [y0, y1].map((y) => [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]]),
  typeof colour === 'function' ? colour : () => colour,
);
/** Six times the volume; positive when the facets face outward. */
export const volume = (faces) => faces.reduce((sum, [, a, b, c]) => sum + dot(a, cross(b, c)), 0);

export const linear = (hex) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
/** `hex` darkened towards another colour, for ice that stands far away. */
export const mix = (a, b, t) => `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('')}`;

// the colours of styles/tokens.css, and the logo's own ice facets
export const ICE = ['#dfe3e2', '#cbd3d4', '#eef2f3', '#bfc4c4', '#dfe3e2', '#cbd3d4', '#e6eff3'];
export const COPPER = ['#954611', '#b26321', '#77320d', '#c67f3a', '#b26321', '#954611'];
export const SNOW = '#f7f9fa';
export const GILT = '#ecc48f';
export const NIGHT = '#0a1319';
