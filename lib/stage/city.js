// The footer: a city of ice towers in deep snow, with the Sleet crystal as its tallest piece. No tower is a real one.
import { crystal } from '../crystal/geometry.js';
import { clamp, follow, lerp, smooth } from '../motion.js';
import { dice, ICE, linear, loft, mix, NIGHT, ring, SNOW, sub } from './solid.js';
import { still } from './still.js';

/** Share of the windows that are lit while New York is open, shut overnight, and shut for a weekend or holiday. */
export const LIT = [0.86, 0.1, 0.015];
const CHANGE = 4; // seconds the lights take when a bell passes
const FILL = 100; // seconds until the roofs hold all the snow they can
const TILT = (6 * Math.PI) / 180;
const STREET = { eye: [0, 0.75, 11], look: [0, 1.75, 0] };
const ABOVE = { eye: [0, 4.9, 13.4], look: [0, 1.25, 0] };
const LIGHT = {
  key: { colour: '#e6eff3', power: 1.9, from: [-3, 5, 4] },
  fill: { sky: '#b4c3ca', ground: '#1b2c36', power: 1.25 },
  copper: { colour: '#c67f3a', power: 3.2, reach: 5, at: [0.5, 1.15, 2.3] },
};
const MARK = 1.9; // units the crystal's own unit takes
const [ON, WARM, OFF] = ['#c67f3a', '#ecc48f', '#1b2c36'];
const DIM = 0.42; // how much of a dark window covers the wall: --night-700 laid thinly, so it stays a little darker than any wall

const TOWERS = (() => {
  const roll = dice(4663);
  const list = [];
  for (let row = 0; row < 11; row++) {
    const z = 3 - row * 1.25;
    const wide = 8.5 - z * 0.75;
    const count = Math.round(wide * 1.45);
    for (let i = 0; i < count; i++) {
      const x = ((i + 0.5) / count - 0.5) * 2 * wide + (roll() - 0.5) * 0.7;
      const at = z + (roll() - 0.5) * 0.7;
      const [size, tall, seed] = [0.27 + roll() * 0.2, roll(), Math.floor(roll() * 1e6)];
      const out = Math.hypot(x, at * 0.7);
      if (out < 1.45 || (at > 0 && Math.abs(x) < 1.35)) continue; // the crystal stands free
      const low = at > 0.6 ? 0.55 : 1; // nothing in front hides what stands behind
      if (list.some((t) => Math.hypot(t.x - x, t.z - at) < t.size + size + 0.12)) continue;
      list.push({ x, z: at, size, seed, high: Math.max(0.45, lerp(2.75, 0.7, clamp(out / 13)) * (0.45 + tall * 0.6) * low) });
    }
  }
  return list.sort((a, b) => a.z - b.z); // the far ones first
})();

/** One tower: { ice, cap, heap, shade, windows }. Each window is { at: four corners, roll }. */
function raise({ x, z, size, high, seed }) {
  const roll = dice(seed);
  const n = 4 + Math.floor(roll() * 3);
  const turn = roll() * Math.PI;
  const [slope, way] = [size * (0.15 + roll() * 0.75), roll() * 6.3];
  const radii = Array.from({ length: n }, () => 0.86 + roll() * 0.28);
  const line = (y, scale, slant = 0) => ring(n, y, (_, i) => size * scale * radii[i], x, z, turn).map(([a, b, c]) => [a, b + slant * Math.cos(Math.atan2(z - c, a - x) - way), c]);
  const step = roll();
  const top = 0.72 + roll() * 0.2;
  const levels = step < 0.4
    ? [line(-0.1, 1.04), line(high * 0.6, 0.98), line(high * 0.64, 0.74), line(high, 0.68, slope * 0.6)]
    : [line(-0.1, 1.04), line(high * (0.45 + roll() * 0.2), 1), line(high, top, slope)];
  const deep = clamp((2 - z) / 13) * 0.5 + 0.1; // far ice is darker, so the rows stay apart without fog
  const ice = loft(levels, (r, i, k) => mix(ICE[(i * 2 + k + r + (seed % 5)) % ICE.length], '#1b2c36', deep), { bottom: false });

  const roof = levels.at(-1);
  const inside = (p, t) => [lerp(p[0], x, t), p[1], lerp(p[2], z, t)];
  const cap = (grow) => loft([
    roof.map((p) => inside(p, -0.07)), roof.map((p) => { const q = inside(p, -0.09); return [q[0], q[1] + 0.03 + 0.09 * grow, q[2]]; }),
    roof.map((p) => { const q = inside(p, 0.3); return [q[0], q[1] + 0.05 + 0.2 * grow, q[2]]; }),
  ], (r, i) => mix(r === 0 ? '#dfe3e2' : [SNOW, '#eef2f3'][i % 2], '#1b2c36', deep * 0.45), { bottom: false });
  const heap = loft([ring(7, -0.06, size * 1.75, x, z, turn), ring(7, 0.13 + roll() * 0.1, size * 1.08, x, z, turn)], (r, i, k) => mix([SNOW, '#eef2f3', '#dfe3e2'][(i + k) % 3], '#1b2c36', deep * 0.35), { bottom: false, top: false });
  const shade = [[2.1, 0.32, 0.012], [1.75, 0.2, 0.02]].map(([scale, push, y]) => {
    const r = ring(7, y, size * scale, x + push, z - push, turn);
    return r.slice(1, -1).map((_, i) => [NIGHT, r[0], r[i + 1], r[i + 2]]);
  });

  const windows = [];
  for (let r = 0; r < levels.length - 1; r++) {
    if (levels[r + 1][0][1] - levels[r][0][1] < 0.2) continue; // a ledge
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const [a, b, c, d] = [levels[r][i], levels[r][j], levels[r + 1][j], levels[r + 1][i]];
      const mid = [(a[0] + b[0]) / 2 - x, (a[2] + b[2]) / 2 - z];
      const l = Math.hypot(...mid);
      if (mid[1] / l < -0.25) continue; // nobody sees the back
      const push = [(mid[0] / l) * 0.012, (mid[1] / l) * 0.012];
      const width = Math.hypot(...sub(b, a));
      const foot = Math.max(a[1], b[1], 0.22);
      const head = Math.min(c[1], d[1]) - 0.1;
      const cols = Math.max(1, Math.floor((width - 0.06) / 0.15));
      const rows = Math.floor((head - foot) / 0.2);
      const spot = (u, y) => {
        const [tl, tr] = [(y - a[1]) / (d[1] - a[1]), (y - b[1]) / (c[1] - b[1])];
        const [p, q] = [[lerp(a[0], d[0], tl), lerp(a[2], d[2], tl)], [lerp(b[0], c[0], tr), lerp(b[2], c[2], tr)]];
        return [lerp(p[0], q[0], u) + push[0], y, lerp(p[1], q[1], u) + push[1]];
      };
      for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
        const chance = roll();
        const warm = roll() < 0.4;
        const u = (col + 0.5) / cols;
        const half = Math.min(0.036, width * 0.12) / width;
        const y = foot + 0.05 + row * 0.2;
        windows.push({ at: [spot(u - half, y), spot(u + half, y), spot(u + half, y + 0.1), spot(u - half, y + 0.1)], roll: chance, on: warm ? WARM : ON });
      }
    }
  }
  return { z, ice, cap, heap, shade, windows, start: roll() * (CHANGE - 0.7) };
}
export const CITY = TOWERS.map(raise);
const isLit = (w, phase) => w.roll < LIT[phase];

/** The snow in front keeps one flat colour, --night-soft, so the drift below the picture carries on from it. */
const FRONT = '#b4c3ca';
const [GROUND, FORE] = (() => {
  const front = [];
  const roll = dice(91);
  const [nx, nz] = [34, 20];
  const grid = Array.from({ length: nz + 1 }, (_, j) => Array.from({ length: nx + 1 }, (_, i) => {
    const z = 10.5 - (j / nz) * 27;
    const hill = z < -11 ? 0.9 * roll() : 0;
    return [(i / nx - 0.5) * 52 + (roll() - 0.5) * 0.8, hill - 0.1 * roll(), z + (roll() - 0.5) * 0.6];
  }));
  const faces = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const [a, b, c, d] = [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]];
    const far = clamp((-6 - a[2]) / 10) * 0.55;
    if (a[2] < 4.4 && b[2] < 4.4) {
      const tint = () => mix([SNOW, '#eef2f3', '#dfe3e2'][Math.floor(roll() * 3)], '#1b2c36', far);
      faces.push([tint(), a, b, c], [tint(), a, c, d]);
    } else front.push([FRONT, a, b, c], [FRONT, a, c, d]);
  }
  return [faces, front];
})();
const FEET = -0.99 * MARK + 0.16; // the tip stands this deep in the snow
const stand = ([x, y, z]) => [x * MARK, y * MARK - FEET - 0.32, z * MARK];
const hexOf = (rgb) => `#${rgb.map((v) => Math.round(v ** (1 / 2.2) * 255).toString(16).padStart(2, '0')).join('')}`;
const MARKS = ['base', 'left', 'right', 'main'].map((name) => {
  const { position, color } = crystal[name];
  const faces = [];
  for (let i = 0; i < position.length; i += 9) {
    faces.push([hexOf([...color.slice(i, i + 3)]), ...[0, 3, 6].map((k) => stand([...position.slice(i + k, i + k + 3)]))]);
  }
  return faces;
});
const EDGES = Array.from({ length: crystal.edges.length / 6 }, (_, i) => [0, 3].map((k) => stand([...crystal.edges.slice(i * 6 + k, i * 6 + k + 3)])));
const MARK_HEAP = loft([ring(9, -0.06, 1.15, 0, 0), ring(9, 0.16, 0.62, 0, 0), ring(9, 0.24, 0.2, 0, 0)], (r, i, k) => [SNOW, '#eef2f3', '#dfe3e2'][(i + k) % 3], { bottom: false });
const MARK_SHADE = [[1.5, 0.45, 0.012], [1.15, 0.3, 0.02]].map(([size, push, y]) => {
  const r = ring(9, y, size, push, -push);
  return r.slice(1, -1).map((_, i) => [NIGHT, r[0], r[i + 1], r[i + 2]]);
});
const DARK = [0.16, 0.2];

/** Triangles in the scene, for the tests: the ground, the crystal and every tower. */
export const count = () => [GROUND, FORE, ...MARKS, MARK_HEAP, ...CITY.flatMap((t) => [t.ice, t.cap(1), t.heap, ...t.shade])].reduce((n, f) => n + f.length, 0)
  + CITY.reduce((n, t) => n + t.windows.length * 2, 0);

/** The city from above, as scripts/draw-city.mjs writes it to public/. */
export function cityStill(phase, w, h) {
  const layers = [{ faces: GROUND, sort: true }, { faces: FORE, flat: true }];
  DARK.forEach((opacity, i) => layers.push({ faces: [...MARK_SHADE[i], ...CITY.flatMap((t) => t.shade[i])], opacity, flat: true }));
  const mark = () => MARKS.forEach((faces) => layers.push({ faces, sort: true, both: true }));
  let drawn = false;
  for (const t of CITY) {
    if (!drawn && t.z > 0) { mark(); layers.push({ lines: EDGES, colour: '#ecc48f' }, { faces: MARK_HEAP }); drawn = true; }
    layers.push({ faces: t.heap }, { faces: t.ice }, { faces: t.windows.filter((win) => !isLit(win, phase)).map((win) => [OFF, ...win.at]), opacity: DIM, flat: true },
      { faces: t.windows.filter((win) => isLit(win, phase)).map((win) => [win.on, ...win.at]).sort((a, b) => (a[0] < b[0] ? -1 : 1)), flat: true }, { faces: t.cap(0.6) });
  }
  return still(layers, { ...ABOVE, w, h, light: LIGHT });
}

/** `state.current`: { at, phase }. `at` is how far the footer has come in, 0 to 1. */
export default function build(kit, state) {
  const { T } = kit;
  const { scene, camera } = kit.stand(LIGHT);
  const join = (key) => CITY.flatMap((t) => t[key]);
  scene.add(kit.solid([...GROUND, ...MARK_HEAP, ...join('heap')]), kit.solid(join('ice')), kit.plain(FORE));
  DARK.forEach((dark, i) => scene.add(kit.shade([...MARK_SHADE[i], ...CITY.flatMap((t) => t.shade[i])], dark)));

  const both = kit.keep(new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.42, metalness: 0.08, side: T.DoubleSide }));
  scene.add(kit.solid(MARKS.flat(), both), kit.lines(EDGES, '#ecc48f'));

  // The snow on the roofs: the same facets when the visitor comes and when the roofs are full, and the way between them.
  const [bare, full] = [0, 1].map((grow) => CITY.flatMap((t) => t.cap(grow)));
  const caps = kit.solid(bare);
  const high = caps.geometry.getAttribute('position');
  const [from, to] = [bare, full].map((faces) => faces.flatMap(([, ...points]) => points.map((p) => p[1])));
  scene.add(caps);

  const windows = CITY.flatMap((t) => t.windows.map((w) => ({ ...w, start: t.start })));
  const panes = kit.plain(windows.map((w) => [OFF, ...w.at]));
  Object.assign(panes.material, { transparent: true, depthWrite: false });
  const glass = new T.BufferAttribute(new Float32Array(windows.length * 24), 4); // the fourth number is how much it covers
  panes.geometry.setAttribute('color', glass);
  scene.add(panes);
  const colours = windows.map((w) => ({ on: linear(w.on), off: linear(OFF) }));
  let phase = state.current.phase;
  let change = null; // { from, t }
  const paint = () => {
    windows.forEach((w, i) => {
      const now = Number(isLit(w, phase));
      const k = change ? lerp(Number(isLit(w, change.from)), now, smooth((change.t - w.start) / 0.6)) : now;
      const { on, off } = colours[i];
      for (let v = 0; v < 6; v++) {
        const n = (i * 6 + v) * 4;
        for (let c = 0; c < 3; c++) glass.array[n + c] = lerp(off[c], on[c], k);
        glass.array[n + 3] = lerp(DIM, 1, k);
      }
    });
    glass.needsUpdate = true;
  };
  paint();

  const springs = { px: { x: 0, v: 0 }, py: { x: 0, v: 0 }, at: { x: state.current.at, v: 0 } };
  let snow = 0; // seconds of it
  let laid = -1;

  return {
    scene,
    camera,
    size(w, h) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    frame({ dt, gap, pointer }) {
      const s = state.current;
      if (s.phase !== phase) {
        change = gap > 1 ? null : { from: phase, t: 0 };
        phase = s.phase;
        paint();
      } else if (change) {
        change.t += dt;
        if (change.t >= CHANGE) change = null;
        paint();
      }
      snow = Math.min(FILL, snow + dt);
      if (snow - laid > 0.1 || laid < 0) {
        laid = snow;
        const grow = 0.25 + 0.75 * Math.sqrt(snow / FILL);
        for (let i = 0; i < from.length; i++) high.array[i * 3 + 1] = lerp(from[i], to[i], grow);
        high.needsUpdate = true;
      }
      if (gap > 1) Object.assign(springs.at, { x: s.at, v: 0 });
      const k = smooth(follow(springs.at, s.at, 0.4, dt));
      const px = follow(springs.px, pointer.x * TILT, 0.6, dt);
      const py = follow(springs.py, pointer.y * TILT * 0.3, 0.6, dt) * k;
      const [eye, look] = ['eye', 'look'].map((name) => STREET[name].map((v, i) => lerp(v, ABOVE[name][i], k)));
      camera.position.set(Math.sin(px) * eye[2], eye[1] + Math.sin(py) * eye[2], Math.cos(px) * eye[2]);
      camera.lookAt(...look);
    },
  };
}
