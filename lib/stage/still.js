// The still picture of a scene: its facets, lit by the same three lights and seen by the same camera,
// drawn as flat SVG paths. It stands in for WebGL before it loads, without it, and with reduced motion.
import { cross, dot, linear, sub, unit } from './solid.js';

/** One cold key, one soft fill, one small copper light. Every scene uses these unless it says otherwise. */
export const LIGHT = {
  key: { colour: '#e6eff3', power: 2.5, from: [-3, 5, 4] },
  fill: { sky: '#cbd3d4', ground: '#1b2c36', power: 1.5 },
  copper: { colour: '#c67f3a', power: 7, reach: 8, at: [2.6, 1.5, 3.4] },
};
export const FOV = 26;

const hex = (rgb) => `#${rgb.map((v) => Math.round(Math.min(1, Math.max(0, v)) ** (1 / 2.2) * 255).toString(16).padStart(2, '0')).join('')}`;

/** What a matt facet looks like: the sum three.js does for its rough material, without the highlight. */
export function lit(colour, a, b, c, light = LIGHT) {
  const n = unit(cross(sub(b, a), sub(c, a)));
  const mid = [0, 1, 2].map((i) => (a[i] + b[i] + c[i]) / 3);
  const key = Math.max(0, dot(n, unit(light.key.from))) * light.key.power;
  const up = n[1] / 2 + 0.5;
  const way = sub(light.copper.at, mid);
  const far = Math.hypot(...way);
  const near = (Math.max(0, 1 - (far / light.copper.reach) ** 4) ** 2 / Math.max(far * far, 0.01)) * light.copper.power * Math.max(0, dot(n, unit(way)));
  const [k, s, g, w] = [light.key.colour, light.fill.sky, light.fill.ground, light.copper.colour].map(linear);
  return hex(linear(colour).map((v, i) => (v / Math.PI) * (k[i] * key + (g[i] + (s[i] - g[i]) * up) * light.fill.power + w[i] * near)));
}

/**
 * @param layers drawn in order: { faces, flat, opacity, sort, both } or { lines, colour }. `flat` skips the light,
 * `both` also draws the facets that face away.
 * @returns [{ d, fill, opacity } | { d, stroke }]
 */
export function still(layers, { eye, look, w, h, fov = FOV, light = LIGHT }) {
  const ahead = unit(sub(look, eye));
  const right = unit(cross(ahead, [0, 1, 0]));
  const up = cross(right, ahead);
  const f = h / 2 / Math.tan((fov * Math.PI) / 360);
  const see = (p) => {
    const q = sub(p, eye);
    const z = dot(q, ahead);
    return z < 0.1 ? null : [w / 2 + (dot(q, right) / z) * f, h / 2 - (dot(q, up) / z) * f, z];
  };
  const xy = (p) => `${+p[0].toFixed(1)} ${+p[1].toFixed(1)}`;
  const out = [];
  const add = (d, fill, opacity) => {
    const last = out.at(-1);
    if (last && last.fill === fill && last.opacity === opacity) last.d += d; // one path for neighbours of one colour
    else out.push({ d, fill, opacity });
  };
  for (const { faces, lines, colour, flat, opacity, sort, both } of layers) {
    if (lines) {
      const d = lines.map(([a, b]) => [see(a), see(b)]).filter(([a, b]) => a && b).map(([a, b]) => `M${xy(a)}L${xy(b)}`).join('');
      if (d) out.push({ d, stroke: colour });
      continue;
    }
    const shown = [];
    for (const [c, ...points] of faces) {
      const seen = points.map(see);
      if (seen.some((p) => !p)) continue;
      const [p, q, r] = seen;
      const away = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) >= 0;
      if (away && !both) continue;
      const [xs, ys] = [seen.map((v) => v[0]), seen.map((v) => v[1])];
      if (Math.max(...xs) < 0 || Math.min(...xs) > w || Math.max(...ys) < 0 || Math.min(...ys) > h) continue;
      const depth = seen.reduce((sum, v) => sum + v[2], 0) / seen.length;
      const [a, b, e] = away ? [points[0], points[2], points[1]] : points;
      shown.push([depth, `M${seen.map(xy).join('L')}Z`, flat ? c : lit(c, a, b, e, light)]);
    }
    if (sort) shown.sort((a, b) => b[0] - a[0]);
    for (const [, d, fill] of shown) add(d, fill, opacity);
  }
  return out;
}
