// Jointed figures for the three robot backdrops. A figure is a tree of plain nodes:
//   { name, at: [x, y, z], turn: [rx, ry, rz], faces, glow, wires, kids }
// `faces` take the light, `glow` keeps its own colour, `wires` are thin lines. The same tree becomes three.js groups
// (raise) and one flat list of facets (flatten), so the scene, its still picture and the tests all agree.
import { cross, dice, loft, mix, move, ring, sub, unit, volume } from './solid.js';

/** Night steel, from --night-700 lifted a little with the logo's own ice. */
export const STEEL = [0.1, 0.17, 0.06, 0.22, 0.13].map((t) => mix('#1b2c36', '#bfc4c4', t));
export const DARK = ['#0f1b22', '#1b2c36', '#13222b'];
export const JOINT = ['#954611', '#b26321', '#77320d', '#c67f3a'];
/** Paint for loft(): walks through a palette so that neighbours differ. */
export const from = (list, shift = 0) => (r, i, k) => list[(r * 2 + i + k + shift) % list.length];

const outward = (faces) => (volume(faces) < 0 ? faces.map(([c, ...p]) => [c, ...p.reverse()]) : faces);

/** A box with cut corners about its own middle. `top` and `foot` scale its two ends, `lean` pushes the top forward. */
export function block([w, h, d], paint, { cut = 0.18, top = 1, foot = 1, lean = 0 } = {}) {
  const c = Math.min(w, d) * cut;
  const line = (y, s, inset) => {
    const [x, z] = [(w / 2) * s - inset, (d / 2) * s - inset];
    const push = lean * (y / h + 0.5);
    return [[x - c, z], [x, z - c], [x, c - z], [x - c, -z], [c - x, -z], [-x, c - z], [-x, z - c], [c - x, z]].map(([a, b]) => [a, y, b + push]);
  };
  const e = Math.min(c, h * 0.22);
  const at = (t) => foot + (top - foot) * t;
  return outward(loft([line(-h / 2, at(0), e * 0.7), line(-h / 2 + e, at(0.1), 0), line(h / 2 - e, at(0.9), 0), line(h / 2, at(1), e * 0.7)], paint));
}

/** A straight prism with `n` sides from a to b, `r` thick at a and `end` thick at b. */
export function limb(a, b, r, paint, { n = 6, end = r } = {}) {
  const along = unit(sub(b, a));
  const side = unit(cross(along, Math.abs(along[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0]));
  const up = cross(side, along);
  const about = (p, size) => Array.from({ length: n }, (_, i) => {
    const t = ((i + 0.5) / n) * Math.PI * 2;
    return [0, 1, 2].map((k) => p[k] + (side[k] * Math.cos(t) + up[k] * Math.sin(t)) * size);
  });
  return outward(loft([about(a, r), about(b, end)], paint));
}
/** A round joint that turns about x: a copper drum with a dark hub on both ends. */
export const drum = (r, wide, { n = 10, x = 0, y = 0, z = 0 } = {}) => [
  ...limb([x - wide / 2, y, z], [x + wide / 2, y, z], r, from(STEEL), { n }),
  ...limb([x - wide / 2 - 0.02, y, z], [x + wide / 2 + 0.02, y, z], r * 0.62, from(JOINT), { n: 8 }),
  ...limb([x - wide / 2 - 0.035, y, z], [x + wide / 2 + 0.035, y, z], r * 0.26, from(DARK), { n: 6 }),
];
/** A flat disc that looks along +z. */
export const disc = ([x, y, z], r, colour, n = 12) => Array.from({ length: n }, (_, i) => {
  const p = (k) => [x + Math.cos((k / n) * Math.PI * 2) * r, y + Math.sin((k / n) * Math.PI * 2) * r, z];
  return [colour, [x, y, z], p(i), p(i + 1)];
});
/** Two facets facing +z. */
export const plate = ([x0, y0], [x1, y1], z, colour) => [[colour, [x0, y0, z], [x1, y0, z], [x1, y1, z]], [colour, [x0, y0, z], [x1, y1, z], [x0, y1, z]]];
/** A heap of snow, open below. */
export const heap = (x, y, z, r, high, seed, n = 9) => {
  const roll = dice(seed);
  const at = (s) => (a, i) => r * s * (0.86 + ((i * 7 + seed) % 5) * 0.06);
  return loft([ring(n, y - high * 0.3, at(1), x, z), ring(n, y + high * 0.55, at(0.72), x, z, 0.2), ring(n, y + high, at(0.28), x, z, 0.4)],
    () => ['#f7f9fa', '#eef2f3', '#dfe3e2'][Math.floor(roll() * 3)], { bottom: false });
};
/** Snow-covered ground as facets. `high(x, z)` is its height, `tint(x, z, roll)` its colour. */
export function field({ wide, near, far, nx, nz, seed, high, tint }) {
  const roll = dice(seed);
  const grid = Array.from({ length: nz + 1 }, (_, j) => Array.from({ length: nx + 1 }, (_, i) => {
    const x = (i / nx - 0.5) * wide + (roll() - 0.5) * (wide / nx) * 0.55;
    const z = near + (j / nz) * (far - near) + (roll() - 0.5) * 0.4;
    return [x, high(x, z) + (roll() - 0.5) * 0.12, z];
  }));
  const faces = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const [a, b, c, d] = [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]];
    const paint = () => tint((a[0] + c[0]) / 2, (a[2] + c[2]) / 2, roll());
    faces.push([paint(), a, b, c], [paint(), a, c, d]);
  }
  return faces;
}

const spin = ([x, y, z], [rx, ry, rz]) => { // three.js order XYZ
  let [c, s] = [Math.cos(rz), Math.sin(rz)];
  [x, y] = [x * c - y * s, x * s + y * c];
  [c, s] = [Math.cos(ry), Math.sin(ry)];
  [x, z] = [x * c + z * s, z * c - x * s];
  [c, s] = [Math.cos(rx), Math.sin(rx)];
  [y, z] = [y * c - z * s, y * s + z * c];
  return [x, y, z];
};
/** Every facet of a tree in the space of its root. */
export function flatten({ at = [0, 0, 0], turn = [0, 0, 0], faces = [], glow = [], wires = [], kids = [] }) {
  const inner = kids.map(flatten);
  const put = (p) => spin(p, turn).map((v, i) => v + at[i]);
  const all = (key, own) => [...own, ...inner.flatMap((k) => k[key])];
  return {
    faces: move(all('faces', faces), put),
    glow: move(all('glow', glow), put),
    wires: all('wires', wires).map((l) => l.map(put)),
  };
}
/** The tree as three.js groups; `joints[name]` is the group and `lamps[name]` the glowing mesh of a named node. */
export function raise(kit, root, { wire = '#ecc48f', material } = {}) {
  const [joints, lamps] = [{}, {}];
  const make = ({ name, at = [0, 0, 0], turn = [0, 0, 0], faces, glow, wires, kids = [] }) => {
    const group = new kit.T.Group();
    group.position.set(...at);
    group.rotation.set(...turn);
    if (faces?.length) group.add(kit.solid(faces, material));
    if (wires?.length) group.add(kit.lines(wires, wire));
    if (glow?.length) {
      const lamp = kit.plain(glow);
      group.add(lamp);
      if (name) lamps[name] = lamp;
    }
    if (name) joints[name] = group;
    for (const kid of kids) group.add(make(kid));
    return group;
  };
  return { root: make(root), joints, lamps };
}
