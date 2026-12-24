// "Pack your own limit": a block of ice on a copper base. Its height is today's limit, its width what is left of it.
import { clamp, follow, lerp, smooth } from '../motion.js';
import { box, clip, COPPER, dice, loft, mix, NIGHT, placed, SNOW } from './solid.js';
import { FOV, still } from './still.js';

const FACETS = ['#f7f9fa', '#cbd3d4', '#e6eff3', '#b4c3ca', '#eef2f3', '#bfc4c4', '#dfe3e2'];
const X = 0.95; // half the width of the whole block
const Z = 0.72;
const HIGH = 3.6; // units a limit at the top of the slider stands high
const GROUND = -0.13;
const PLINTH = 1.12; // the copper base against the block; never more than 1.15
const DULL = 0.22; // how much darker the ice gets under a full frost, so the white shows on it
const TILT = (6 * Math.PI) / 180;
const TURN = [-0.72, -0.18]; // from the first sight of it to the last
const LIGHT = {
  key: { colour: '#e6eff3', power: 2.2, from: [0.9, 4.6, 4.6] },
  fill: { sky: '#e6eff3', ground: '#b4c3ca', power: 1.75 },
  copper: { colour: '#c67f3a', power: 1.6, reach: 6, at: [2.2, -0.25, 2.4] },
};

/** The camera steps back for a large daily limit, so the tallest block fits and a small one is still seen.
 *  It goes by the limit while New York is open: the frost and a spend change the block, not the distance. */
const frameHigh = (open) => Math.max(2.95, open * HIGH * 1.36);
const viewOf = (high) => {
  const back = high / 2 / Math.tan((FOV * Math.PI) / 360);
  return { eye: [0, high * 0.29 + back * 0.17, back], look: [0, high * 0.29, 0] };
};

/** The outline seen from above, counter-clockwise from the front left. The right side is one flat cut face. */
const outline = () => [
  [-X + 0.3, Z], [0.2, Z + 0.05], [X - 0.1, Z], [X, Z - 0.1], [X, -Z + 0.1], [X - 0.1, -Z], [-X + 0.24, -Z], [-X, -Z + 0.24], [-X, Z - 0.36],
];
const at = (y, scale = 1, jitter = () => [0, 0, 0]) => outline().map(([x, z], i) => {
  const [a, b, c] = jitter(i);
  return [x * scale + a, y + b, z * scale + c];
});

const roll = dice(7);
const CUT = '#f7f9fa'; // a sawn face: one pale colour, no facets
/** How the ice is broken half way up: a few deep corners, and nothing on the cut face. */
const BREAK = [[0.12, 0.2, 0.04], [-0.24, -0.16, 0.06], [0, 0.12, 0], [0, 0.12, 0], [0, 0, 0], [0, 0, 0], [0.05, 0.1, 0], [0, -0.1, 0.05], [0.02, -0.14, -0.08]];
/** One unit high; the scene stretches it to the limit. */
export const ICE_BLOCK = loft([at(0), at(0.5, 1, (i) => BREAK[i]), at(1)], (r, i, k) => (i === 3 ? CUT : FACETS[(r * 5 + i * 2 + k * 3) % FACETS.length]));
const CAP = loft([at(0), at(0.05, 0.965), at(0.07, 0.9)], () => SNOW);

/** Frost on the sides, one unit high, with a jagged upper edge. */
const FROST = (() => {
  const foot = at(0, 1.09); // outside every bulge of the ice
  const line = foot.flatMap((a, i) => {
    const b = foot[(i + 1) % foot.length];
    const parts = Math.max(1, Math.round(Math.hypot(a[0] - b[0], a[2] - b[2]) / 0.2));
    return Array.from({ length: parts }, (_, k) => [lerp(a[0], b[0], k / parts), 0.42 + roll() * 0.2, lerp(a[2], b[2], k / parts)]);
  });
  return line.flatMap((l, i) => {
    const r = line[(i + 1) % line.length];
    const t = 0.3 + roll() * 0.4;
    const tip = [lerp(l[0], r[0], t), Math.max(l[1], r[1]) + 0.08 + roll() * 0.38, lerp(l[2], r[2], t)];
    const [l0, r0] = [[l[0], 0, l[2]], [r[0], 0, r[2]]];
    return [['#eef2f3', l0, r0, r], [SNOW, l0, r, l], ['#dfe3e2', l, r, tip]];
  });
})();

const plinth = [at(GROUND, PLINTH), at(-0.03, PLINTH), at(0, PLINTH - 0.03)];
export const BASE = loft(plinth, (r, i, k) => (r === 2 ? '#954611' : COPPER[(i * 2 + r + k) % COPPER.length]));
const GILT = plinth.slice(1).flatMap((line, r) => line.flatMap((p, i) => [
  [p, line[(i + 1) % line.length]], ...(r ? [] : [[p, plinth[2][i]], [p, plinth[0][i]]]),
]));
const OPEN_LINES = [at(0, 1.02), at(1, 1.02)].flatMap((line) => line.map((p, i) => [p, line[(i + 1) % line.length]]))
  .concat([0, 2, 3, 4, 5, 6, 7, 8].map((i) => [at(0, 1.02)[i], at(1, 1.02)[i]]));

const DRIFT = (() => {
  const side = dice(23);
  const [nx, nz] = [26, 9];
  const grid = Array.from({ length: nz + 1 }, (_, j) => Array.from({ length: nx + 1 }, (_, i) => {
    const x = (i / nx - 0.5) * 22 + (side() - 0.5) * 0.4;
    const z = 6 - (j / nz) * 9.4 + (side() - 0.5) * 0.4;
    const far = clamp((Math.hypot(x, z * 1.3) - 2) / 3);
    return [x, GROUND + (side() - 0.35) * 0.42 * far + (z < -1.5 ? 0.25 * far : 0), z];
  }));
  const faces = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const [a, b, c, d] = [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]];
    const tint = () => [SNOW, '#eef2f3', '#dfe3e2'][Math.floor(side() * 3)];
    faces.push([tint(), a, b, c], [tint(), a, c, d]);
  }
  return faces;
})();
const shadow = (scale, y) => { const r = at(GROUND + y, scale); return r.slice(1, -1).map((_, i) => [NIGHT, r[0], r[i + 1], r[i + 2]]); };
const SHADOWS = [[1.42, 0.012, 0.12], [1.28, 0.02, 0.16], [1.18, 0.028, 0.22]].map(([scale, y, dark]) => [shadow(scale, y), dark]);

const xAt = (share) => lerp(-X - 0.03, X + 0.03, share);
/** The part of `faces` between two shares of the width. */
export function slab(faces, from, to, cap = CUT) {
  let out = faces;
  if (to < 1) out = clip(out, [1, 0, 0], xAt(to), cap);
  if (from > 0) out = clip(out, [-1, 0, 0], -xAt(from), cap);
  return out;
}

/** Drawn from the same facets: `high`, `open`, `wide` and `frost` are 0 to 1, as in the scene. */
export function blockStill({ high, open, wide, frost }, w, h) {
  const turn = (TURN[0] + TURN[1]) / 2;
  const set = (faces, more) => placed(faces, { turn, ...more });
  const turned = (lines, more) => set(lines.map((l) => [0, ...l]), more).map(([, ...l]) => l);
  const tall = high * HIGH;
  const whole = high > 0.002 && wide > 0.002;
  return still([
    { faces: DRIFT, sort: true },
    ...SHADOWS.map(([faces, opacity]) => ({ faces: set(faces), opacity, flat: true })),
    { faces: set(BASE), sort: true },
    { lines: turned(GILT).filter(([a, b]) => a[2] + b[2] > -0.2 || a[1] + b[1] > -0.01), colour: '#ecc48f' },
    ...(open - high > 0.01 ? [{ lines: turned(OPEN_LINES, { sy: open * HIGH }), colour: '#ecc48f' }] : []),
    ...(whole ? [
      { faces: set(slab(ICE_BLOCK, 0, wide), { sy: tall }).map(([c, ...p]) => [mix(c, '#1b2c36', DULL * frost), ...p]), sort: true },
      ...(frost ? [{ faces: set(slab(FROST, 0, wide, null), { sy: tall * frost }), sort: true }] : []),
      { faces: set(slab(CAP, 0, wide), { y: tall }), sort: true },
    ] : []),
  ], { ...viewOf(frameHigh(open)), w, h, light: LIGHT });
}

const SWEEP = 0.42; // seconds each part of a cut takes
const SLIDE = 0.55;
const DROP = 0.75;
const SINK = 0.9;

/** `state.current`: { high, open, wide, frost, turn, event }, where event is { id, cut: { from, to } } or { id, crack: true }. */
export default function build(kit, state) {
  const { scene, camera } = kit.stand(LIGHT);
  const { Group } = kit.T;
  const turntable = new Group();
  scene.add(kit.solid(DRIFT), turntable);
  for (const [faces, dark] of SHADOWS) turntable.add(kit.shade(faces, dark));
  turntable.add(kit.solid(BASE), kit.lines(GILT, '#ecc48f'));
  const ghost = kit.lines(OPEN_LINES, '#ecc48f');
  turntable.add(ghost);

  const piece = () => {
    const group = new Group();
    const parts = [ICE_BLOCK, FROST, CAP].map((faces) => kit.solid(faces));
    for (const i of [0, 1]) parts[i].material = kit.keep(parts[i].material.clone());
    parts[0].material.roughness = 0.34; // clear ice: a sharp facet catches the light
    parts[1].material.side = kit.T.DoubleSide;
    group.add(...parts);
    turntable.add(group);
    return {
      group,
      cut: (from, to) => [ICE_BLOCK, FROST, CAP].forEach((faces, i) => kit.reshape(parts[i], slab(faces, from, to, i === 1 ? null : undefined))),
      pose(tall, frost) {
        group.visible = tall > 0.004;
        parts[0].scale.y = Math.max(tall, 0.001);
        parts[0].material.color.setScalar(1 - frost * DULL * 1.6);
        parts[1].visible = frost > 0.01;
        parts[1].scale.y = Math.max(tall * frost, 0.001);
        parts[2].position.y = tall;
      },
    };
  };
  const block = piece();
  const slice = piece();
  slice.group.visible = false;

  const blade = new Group();
  const sheet = kit.shade(box([-0.011, 0, -Z - 0.14], [0.011, 1, Z + 0.14], '#ecc48f'), 1);
  blade.add(sheet);
  blade.visible = false;
  turntable.add(blade);
  const crack = kit.shade([[NIGHT, [0, 0, 0], [0, 0, 0], [0, 0, 0]]], 0);
  turntable.add(crack);

  const now = state.current;
  const springs = { far: { x: frameHigh(now.open), v: 0 }, high: { x: now.high, v: 0 }, frost: { x: now.frost, v: 0 }, turn: { x: now.turn, v: 0 }, wide: { x: now.wide, v: 0 }, px: { x: 0, v: 0 }, py: { x: 0, v: 0 } };
  let shape = -1;
  let event = now.event?.id;
  let cut = null; // { from, to, t }
  let flash = null; // { t }

  const drawCrack = (tall, wide) => {
    const pick = dice(event * 97 + 5);
    const right = xAt(wide) - 0.12;
    const x0 = lerp(-X + 0.25, right, 0.35 + pick() * 0.3);
    const line = Array.from({ length: 7 }, (_, i) => [clamp(x0 + (i % 2 ? 0.07 : -0.05) + (pick() - 0.5) * 0.08 + i * 0.012, -X + 0.22, right), tall * (1 - i * 0.12)]);
    const faces = [];
    const strip = (a, b, wa, wb) => faces.push(
      [NIGHT, [a[0] - wa, a[1], Z + 0.13], [b[0] - wb, b[1], Z + 0.13], [b[0] + wb, b[1], Z + 0.13]],
      [NIGHT, [a[0] - wa, a[1], Z + 0.13], [b[0] + wb, b[1], Z + 0.13], [a[0] + wa, a[1], Z + 0.13]],
    );
    line.slice(1).forEach((p, i) => strip(line[i], p, 0.016 * (1 - i / 7), 0.016 * (1 - (i + 1) / 7)));
    const [m, side] = [line[2], pick() < 0.5 ? -1 : 1];
    strip(m, [clamp(m[0] + side * 0.16, -X + 0.22, right), m[1] - tall * 0.12], 0.01, 0.001);
    kit.reshape(crack, faces);
  };

  return {
    scene,
    camera,
    size(w, h) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    frame({ dt, gap, pointer }) {
      const s = state.current;
      if (s.event && s.event.id !== event) {
        event = s.event.id;
        if (s.event.cut) {
          cut = { ...s.event.cut, t: 0 };
          block.cut(0, Math.max(cut.to, 0));
          slice.cut(cut.to, cut.from);
          shape = cut.to;
          Object.assign(springs.wide, { x: cut.to, v: 0 });
        } else if (s.high > 0 && s.wide > 0) {
          drawCrack(springs.high.x * HIGH, s.wide);
          flash = { t: 0 };
        }
      }
      if (gap > 1) Object.assign(springs.turn, { x: s.turn, v: 0 });
      const high = follow(springs.high, s.high, 0.4, dt);
      const frost = follow(springs.frost, s.frost, 0.7, dt);
      const wide = cut ? cut.to : follow(springs.wide, s.wide, 0.35, dt);
      const turn = lerp(...TURN, follow(springs.turn, s.turn, 0.35, dt));
      turntable.rotation.set(follow(springs.py, pointer.y * TILT * 0.5, 0.5, dt), turn + follow(springs.px, pointer.x * TILT, 0.5, dt), 0);
      if (Math.abs(wide - shape) > 0.002 || (wide !== shape && Math.abs(wide - s.wide) < 0.0005)) {
        shape = wide > 0.999 ? 1 : wide;
        block.cut(0, shape);
      }
      const tall = high * HIGH;
      block.pose(shape > 0.002 ? tall : 0, frost);
      ghost.visible = s.open - high > 0.01;
      ghost.scale.y = Math.max(s.open * HIGH, 0.001);

      blade.visible = false;
      if (cut) {
        cut.t += dt;
        const { t } = cut;
        const edge = xAt(cut.to);
        slice.pose(tall, frost);
        blade.visible = t < SWEEP;
        const edgeY = lerp(tall + 0.17, 0, smooth(t / SWEEP)); // the line runs from the top of the snow down to the base
        blade.position.set(edge, edgeY, 0);
        blade.scale.y = Math.max(0.001, tall + 0.17 - edgeY);
        const out = smooth((t - SWEEP) / SLIDE);
        const down = clamp((t - SWEEP - SLIDE * 0.75) / DROP);
        const gone = smooth((t - SWEEP - SLIDE * 0.75 - DROP) / SINK);
        const lean = -1.35 * down * down;
        // it tips over its lower outer corner and comes to lie in the snow beside the base
        const foot = xAt(cut.from);
        const [px, py] = [foot * Math.cos(lean), foot * Math.sin(lean)];
        slice.group.rotation.z = lean;
        slice.group.position.set(foot - px + out * 0.42 + down * 0.35, -py + (GROUND + 0.08) * down * down - gone * 1.5, 0);
        if (gone >= 1) {
          cut = null;
          slice.group.visible = false;
        }
      }
      if (flash) {
        flash.t += dt;
        crack.material.opacity = 0.85 * smooth(flash.t / 0.08) * (1 - smooth((flash.t - 0.5) / 0.9));
        if (flash.t > 1.5) flash = null;
      }
      crack.visible = Boolean(flash);

      const { eye, look } = viewOf(follow(springs.far, frameHigh(s.open), 0.5, dt));
      camera.position.set(...eye);
      camera.lookAt(...look);
    },
  };
}
