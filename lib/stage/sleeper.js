// The end of the page: an old ice-grey robot, snowed in up to its chest under a low moon. It wakes when somebody comes down here.
import { clamp, follow, lerp, smooth } from '../motion.js';
import { block, DARK, disc, field, flatten, from, heap, JOINT, limb, plate, raise } from './rig.js';
import { dice, ICE, loft, mix, move, ring } from './solid.js';
import { still } from './still.js';

const LIGHT = {
  key: { colour: '#e6eff3', power: 2.0, from: [-3.2, 4.2, 2.6] }, // the moon's side
  fill: { sky: '#cbd3d4', ground: '#1b2c36', power: 1.05 },
  copper: { colour: '#c67f3a', power: 4.5, reach: 5, at: [1.9, 0.6, 2.6] },
};
const VIEW = { eye: [0, 0.95, 9.6], look: [0, 0.6, 0] };
const NIGHT = '#060c10'; // --night-950, the footer
const STONE = ICE.slice(0, 6).map((c, i) => mix(c, '#1b2c36', 0.42 + (i % 3) * 0.07));
const FROST = ['#f7f9fa', '#eef2f3', '#dfe3e2'];
const shift = (faces, [x, y, z]) => move(faces, ([a, b, c]) => [a + x, b + y, c + z]);

/** The snow on top of a part: `size` of the part, y of its lid. */
const cap = ([w, d], y, high, seed) => {
  const roll = dice(seed);
  const edge = (s, up) => ring(12, y + up, (a) => s / Math.max(Math.abs(Math.cos(a)) / (w / 2), Math.abs(Math.sin(a)) / (d / 2)) ** 1).map(([a, b, c]) => [a * 0.98, b + (roll() - 0.5) * high * 0.35, c * 0.98]);
  return loft([edge(1.03, -0.05 - high * 0.4), edge(1.0, high * 0.45), edge(0.62, high)], () => FROST[Math.floor(roll() * 3)], { bottom: false });
};
const eye = (x) => [...disc([x, 0, 0], 0.15, '#0a1319', 14)];
const EYES = [-0.235, 0.235];
export const SLEEPER = {
  name: 'body', at: [0, -0.42, 0], turn: [0.05, -0.28, -0.05],
  faces: [
    ...block([1.42, 1.2, 0.92], from(STONE), { cut: 0.16, top: 0.98 }), ...shift(block([0.8, 0.56, 0.08], from(STONE, 2), { cut: 0.12 }), [0, 0.12, 0.47]),
    ...shift(plate([-0.3, -0.16], [0.3, 0.2], 0, '#0f1b22'), [0, 0.1, 0.515]),
    ...[-1, 1].flatMap((s) => [
      ...shift(loft([ring(10, -0.5, 0.3), ring(10, 0.0, 0.37), ring(10, 0.24, 0.29), ring(10, 0.35, 0.11)], from(STONE, 1)), [s * 0.92, 0.16, 0]),
      ...limb([s * 1.0, 0.1, 0.05], [s * 1.12, -0.35, 0.2], 0.2, from(STONE, 3), { n: 8 }), ...limb([s * 0.72, 0.1, 0], [s * 0.8, 0.1, 0], 0.3, from(JOINT), { n: 10 }),
    ]),
    ...shift(cap([1.4, 0.9], 0.6, 0.16, 5), [0, 0, 0]), ...[-1, 1].flatMap((s) => shift(cap([0.62, 0.62], 0.45, 0.15, 9 + s), [s * 0.93, 0, 0])),
    ...limb([0, 0.55, 0], [0, 0.86, 0], 0.2, from(DARK), { n: 10 }),
  ],
  kids: [
    { name: 'vent', at: [0, 0.12, 0.525], glow: [-0.09, -0.03, 0.03, 0.09].flatMap((y) => plate([-0.22, y - 0.013], [0.22, y + 0.013], 0, '#c67f3a')) },
    {
      name: 'head', at: [0, 1.36, 0.06], turn: [0.08, -0.16, 0.06],
      faces: [
        ...block([1.12, 0.98, 0.9], from(STONE, 1), { cut: 0.2, top: 0.94, foot: 0.95 }),
        ...[-1, 1].flatMap((s) => [...limb([s * 0.52, -0.02, 0], [s * 0.68, -0.02, 0], 0.27, from(STONE, 2), { n: 12 }), ...limb([s * 0.68, -0.02, 0], [s * 0.75, -0.02, 0], 0.19, from(JOINT), { n: 10 }), ...limb([s * 0.75, -0.02, 0], [s * 0.77, -0.02, 0], 0.09, from(DARK), { n: 8 })]),
        ...EYES.flatMap((x) => limb([x, 0.06, 0.4], [x, 0.06, 0.475], 0.2, from(STONE, 4), { n: 14, end: 0.185 })),
        ...shift(block([0.46, 0.1, 0.06], from(DARK), { cut: 0.2 }), [0, -0.28, 0.44]),
      ],
      glow: shift(EYES.flatMap(eye), [0, 0.06, 0.478]),
      kids: [
        { name: 'eyes', at: [0, 0.06, 0.482], glow: EYES.flatMap((x) => [...disc([x, 0, 0], 0.105, '#c67f3a', 14), ...disc([x, 0, 0.003], 0.06, '#ecc48f', 12)]) },
        { name: 'hat', at: [0, 0, 0], faces: cap([1.06, 0.86], 0.46, 0.2, 21) },
      ],
    },
  ],
};
/** The snow it sits in. */
const DRIFTS = [...heap(-1.05, -0.62, 0.75, 1.0, 0.52, 3), ...heap(1.15, -0.64, 0.7, 1.1, 0.6, 14), ...heap(0.1, -0.66, 0.95, 1.15, 0.36, 8, 11), ...heap(-2.3, -0.7, 0.2, 1.2, 0.35, 6), ...heap(2.5, -0.7, -0.1, 1.3, 0.4, 2)]
  .map(([c, ...p]) => [mix(c, NIGHT, clamp(0.16 + Math.abs(p[0][0]) * 0.1 + (p[0][1] < -0.5 ? 0.12 : 0))), ...p]);

const high = (x, z) => -0.62 + Math.sin(x * 0.7 + z * 0.4) * 0.14 + clamp((-z - 3) / 9) * 0.55 + clamp((Math.abs(x) - 4) / 9) * 0.7 - clamp((z - 2) / 3) * 0.5;
const tint = (x, z, roll) => mix(['#cbd3d4', '#dfe3e2', '#bfc4c4', '#b4c3ca'][Math.floor(roll * 4) % 4], NIGHT,
  clamp(0.3 + Math.hypot(x * 0.62, z * 0.7) * 0.075 + clamp((z - 1.8) / 2.4) * 0.6 + ((roll * 7) % 1) * 0.06, 0, 0.94));
export const SNOWFIELD = field({ wide: 36, near: 5.4, far: -13, nx: 38, nz: 18, seed: 51, high, tint });

/** Firs on the ridge, darker the farther they stand. */
const FIRS = (() => {
  const roll = dice(303);
  return Array.from({ length: 46 }, (_, i) => {
    const side = i % 2 ? 1 : -1;
    const x = side * (3.4 + roll() * 12);
    const z = -7 - roll() * 5;
    const tall = 0.9 + roll() * 1.5;
    const foot = high(x, z) - 0.1;
    const dark = (r) => mix(['#1b2c36', '#22343e', '#48565d'][r % 3], NIGHT, 0.45 + clamp((-z - 7) / 9));
    return [0, 1, 2].flatMap((k) => loft([ring(6, foot + tall * (0.12 + k * 0.26), tall * (0.25 - k * 0.06), x, z, k), ring(6, foot + tall * (0.5 + k * 0.25), 0.01, x, z, k)], (r, a) => dark(a + k), { bottom: false, top: false }));
  }).flat();
})();
/** Circuits under the ice: straight runs with one 45 degree bend and a pad at the end. */
const CIRCUIT = (() => {
  const roll = dice(808);
  return Array.from({ length: 22 }, (_, i) => {
    const side = i % 2 ? 1 : -1;
    const z = 3.1 - (i >> 1) * 0.42;
    const from0 = side * (1.7 + roll() * 0.6);
    const bend = side * (2.6 + roll() * 2.4);
    const step = (roll() < 0.5 ? 1 : -1) * (0.25 + roll() * 0.35);
    return [[from0, z], [bend, z], [bend + side * Math.abs(step), z + step], [side * (6 + roll() * 5), z + step]].map(([a, c]) => [a, high(a, c) + 0.13, c]);
  });
})();
const circuitLines = CIRCUIT.flatMap((l) => l.slice(1).map((p, i) => [l[i], p]));
const MOON = { at: [-3.5, 2.75, -9], r: 0.5 };

/** Leaves the top of the picture free for the links: the robot always stands in the lower part. */
const zoom = (aspect) => Math.max(1, 1.35 / aspect);
export function sleeperStill(w, h) {
  const { faces, glow } = flatten(SLEEPER);
  const k = zoom(w / h);
  return still([{ faces: disc(MOON.at, MOON.r, '#dfe3e2', 24), flat: true }, { faces: FIRS, sort: true }, { faces: SNOWFIELD, sort: true }, { lines: circuitLines, colour: '#77320d' },
    { faces, sort: true }, { faces: glow, flat: true }, { faces: DRIFTS, sort: true }],
  { eye: VIEW.eye.map((v, i) => (i === 2 ? v * k : v)), look: VIEW.look, w, h, light: LIGHT });
}

const FALLS = 26; // clumps of snow that come off the head
const EVERY = 11; // seconds between two shakes

/** `state.current`: { awake, held }. `awake` goes 0 to 1 as the end of the page comes in. */
export default function build(kit, state) {
  const { T } = kit;
  const { scene, camera } = kit.stand(LIGHT);
  const stone = kit.keep(new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.78, metalness: 0.05 }));
  const { root, joints: j, lamps } = raise(kit, SLEEPER, { material: stone });
  const circuit = kit.lines(circuitLines, '#c67f3a');
  Object.assign(circuit.material, { transparent: true, opacity: 0.25 });
  scene.add(kit.plain(disc(MOON.at, MOON.r, '#dfe3e2', 24)), kit.solid(FIRS), kit.solid(SNOWFIELD), kit.solid(DRIFTS), circuit, root);

  const sparks = CIRCUIT.map((line, i) => {
    const m = kit.plain(limb([-0.05, 0, 0], [0.05, 0, 0], 0.022, () => '#ecc48f', { n: 5 }));
    scene.add(m);
    return { m, line, off: (i * 0.618) % 1 };
  });
  const roll = dice(99);
  const clumps = Array.from({ length: FALLS }, () => {
    const m = kit.solid(loft([ring(5, -0.03, 0.03), ring(5, 0, 0.055), ring(5, 0.035, 0.02)], from(FROST)));
    m.visible = false;
    scene.add(m);
    return { m, v: [0, 0, 0] };
  });
  const s = { awake: { x: 0, v: 0 }, px: { x: 0, v: 0 }, py: { x: 0, v: 0 } };
  let t = 0;
  let snow = 1; // how much lies on its head
  let next = 3.2; // seconds until it shakes
  let shake = -1;
  let blink = 2;
  return {
    scene, camera,
    size(w, h) { camera.aspect = w / h; camera.userData.zoom = zoom(w / h); camera.updateProjectionMatrix(); },
    frame({ dt, pointer }) {
      const { awake: want, held } = state.current;
      if (held) dt = 0.0001;
      t += dt;
      const awake = follow(s.awake, smooth(want), 1.1, dt);
      const [px, py] = [follow(s.px, pointer.x * awake, 0.6, dt), follow(s.py, pointer.y * awake, 0.6, dt)];

      if (awake > 0.7) next -= dt;
      if (next < 0) {
        next = EVERY;
        shake = 0;
        for (const c of clumps) {
          c.m.position.set((roll() - 0.5) * 1.1, 1.45 + roll() * 0.12, 0.15 + (roll() - 0.5) * 0.7);
          c.v = [(roll() - 0.5) * 2.2, 0.5 + roll() * 1.1, 0.3 + roll() * 0.9];
          c.m.visible = true;
        }
      }
      let wag = 0;
      if (shake >= 0) {
        shake += dt;
        wag = Math.sin(shake * 21) * 0.2 * (1 - smooth(shake / 0.95));
        snow = Math.max(0.25, snow - dt * 1.1);
        if (shake > 0.95) shake = -1;
      } else snow = Math.min(1, snow + dt * 0.085); // it snows on
      j.hat.position.y = (snow - 1) * 0.17;
      for (const { m, v } of clumps) {
        if (!m.visible) continue;
        v[1] -= 4.2 * dt;
        m.position.x += v[0] * dt; m.position.y += v[1] * dt; m.position.z += v[2] * dt;
        m.rotation.x += dt * 4;
        if (m.position.y < -0.45) m.visible = false;
      }

      const breath = Math.sin(t * 0.9) * 0.012 * awake;
      root.position.y = SLEEPER.at[1] + breath;
      j.head.rotation.set(lerp(0.3, 0.02, awake) + py * 0.18, -0.16 + px * 0.55 + wag + Math.sin(t * 0.3) * 0.1 * awake, 0.06 + Math.sin(t * 0.41) * 0.04 * awake);
      blink -= dt;
      if (blink < -0.16) blink = 2 + roll() * 4;
      j.eyes.scale.y = blink < 0 ? 0.1 : lerp(0.14, 1, smooth(awake * 1.4 - 0.2));
      lamps.eyes.material.color.setScalar(lerp(0.12, 1, awake) * (0.9 + 0.1 * Math.sin(t * 3)));
      lamps.vent.material.color.setScalar(lerp(0.1, 0.65, awake) + 0.35 * awake * Math.sin(t * 1.4));
      circuit.material.opacity = 0.12 + awake * (0.3 + 0.08 * Math.sin(t * 1.4));
      for (const { m, line, off } of sparks) {
        const k = ((t * 0.11 + off) % 1) * 5;
        const i = Math.floor(k);
        m.visible = i < line.length - 1 && awake > 0.3;
        if (m.visible) m.position.set(...line[i].map((v, a) => lerp(v, line[i + 1][a], k - i)));
      }
      camera.position.set(px * 0.3, VIEW.eye[1] - py * 0.1, VIEW.eye[2] * camera.userData.zoom);
      camera.lookAt(...VIEW.look);
    },
  };
}
