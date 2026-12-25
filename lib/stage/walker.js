// Behind the hero: a tall steel robot that walks out of a valley of ice and stops to look at the visitor.
import { clamp, follow, lerp, smooth } from '../motion.js';
import { block, DARK, disc, drum, field, flatten, from, JOINT, limb, plate, raise, STEEL } from './rig.js';
import { mix, move } from './solid.js';
import { FOV, still } from './still.js';

const LIGHT = {
  key: { colour: '#e6eff3', power: 2.6, from: [3.4, 5, -1.2] }, // from behind, so the figure has a cold rim
  fill: { sky: '#cbd3d4', ground: '#48565d', power: 1.75 },
  copper: { colour: '#c67f3a', power: 11, reach: 9, at: [-0.6, 1.3, 3.4] },
};
const VIEW = { eye: [0, 1.5, 11.4], look: [0, 2.12, 0] };
const STEP = 0.95; // units one step carries it
const FAR = -7; // where it comes from
const HERE = -0.4; // where it stops
const ON = 2.2; // units it still walks while the hero scrolls away

const arm = (side) => {
  const s = side < 0 ? 'left' : 'right';
  const finger = (x, z, long) => ({ at: [x, -0.17, z], turn: [-0.25, 0, x * 1.4], faces: [
    ...limb([0, 0, 0], [0, -long, 0], 0.028, from(STEEL), { n: 5 }), ...limb([0, -long, 0], [0, -long * 1.8, 0.03], 0.022, from(DARK), { n: 5, end: 0.012 }),
  ] });
  return {
    name: `${s}Arm`, at: [side * 0.72, 0.3, 0], turn: [0, 0, side * 0.07],
    faces: [
      ...drum(0.235, 0.27),
      ...block([0.36, 0.13, 0.42], from(STEEL, 1), { top: 0.72 }).map(([c, ...p]) => [c, ...p.map(([x, y, z]) => [x, y + 0.22, z])]),
      ...limb([-0.07, -0.15, 0], [-0.07, -0.84, 0], 0.05, from(STEEL)), ...limb([0.07, -0.15, 0.02], [0.07, -0.84, 0.02], 0.05, from(STEEL, 2)),
      ...limb([0, -0.2, -0.11], [0, -0.7, -0.08], 0.034, from(JOINT)),
      ...block([0.25, 0.3, 0.24], from(STEEL, 3)).map(([c, ...p]) => [c, ...p.map(([x, y, z]) => [x, y - 0.42, z])]),
    ],
    kids: [{
      name: `${s}Elbow`, at: [0, -0.92, 0], turn: [-0.22, 0, 0],
      faces: [
        ...drum(0.135, 0.24), ...limb([0, -0.1, 0], [0, -0.78, 0], 0.105, from(STEEL, 1), { n: 7, end: 0.075 }),
        ...limb([side * 0.09, -0.08, -0.06], [side * 0.06, -0.7, -0.03], 0.026, from(JOINT)), ...limb([0, -0.74, 0], [0, -0.82, 0], 0.09, from(JOINT), { n: 8 }),
      ],
      kids: [{
        name: `${s}Hand`, at: [0, -0.86, 0], faces: block([0.17, 0.22, 0.11], from(DARK), { top: 0.8 }).map(([c, ...p]) => [c, ...p.map(([x, y, z]) => [x, y - 0.08, z])]),
        kids: [finger(-0.06, 0.02, 0.12), finger(0, 0.03, 0.14), finger(0.06, 0.02, 0.12), { at: [-side * 0.09, -0.06, 0.03], turn: [-0.4, 0, -side * 0.7], faces: limb([0, 0, 0], [0, -0.16, 0], 0.026, from(STEEL), { n: 5, end: 0.014 }) }],
      }],
    }],
  };
};
const leg = (side) => {
  const s = side < 0 ? 'left' : 'right';
  return {
    name: `${s}Leg`, at: [side * 0.33, -0.08, 0],
    faces: [
      ...drum(0.2, 0.24), ...limb([-0.075, -0.12, 0], [-0.06, -0.86, 0], 0.06, from(STEEL)), ...limb([0.075, -0.12, 0], [0.06, -0.86, 0], 0.06, from(STEEL, 2)),
      ...block([0.3, 0.46, 0.27], from(STEEL, 1), { top: 1.1, foot: 0.8 }).map(([c, ...p]) => [c, ...p.map(([x, y, z]) => [x, y - 0.42, z + 0.03])]),
      ...limb([0, -0.2, -0.17], [0, -0.82, -0.12], 0.036, from(JOINT)),
    ],
    kids: [{
      name: `${s}Knee`, at: [0, -0.92, 0],
      faces: [
        ...drum(0.15, 0.25), ...limb([0, -0.12, 0.02], [0, -0.78, 0], 0.085, from(STEEL, 3), { n: 7 }), ...limb([0, -0.1, -0.12], [0, -0.74, -0.08], 0.032, from(JOINT)),
        ...block([0.31, 0.52, 0.36], from(STEEL), { top: 0.72, foot: 1.06 }).map(([c, ...p]) => [c, ...p.map(([x, y, z]) => [x, y - 0.62, z + 0.03])]),
        ...block([0.36, 0.17, 0.56], from(DARK), { top: 0.86 }).map(([c, ...p]) => [c, ...p.map(([x, y, z]) => [x, y - 0.93, z + 0.09])]),
      ],
    }],
  };
};
const HIP = 1.97;
export const WALKER = {
  name: 'body', at: [0, HIP, 0], turn: [0, -0.3, 0],
  faces: [
    ...block([0.56, 0.36, 0.4], from(STEEL, 2), { top: 1.1, foot: 0.62 }),
    ...[0.24, 0.33, 0.42].flatMap((y, i) => limb([0, y, 0], [0, y + 0.06, 0], 0.17 - i * 0.02, from(i % 2 ? JOINT : STEEL), { n: 9 })), ...limb([0, 0.1, 0], [0, 0.6, 0], 0.075, from(DARK)),
  ],
  wires: [[[-0.1, -0.16, 0.12], [-0.16, -0.44, 0.16]], [[-0.16, -0.44, 0.16], [-0.12, -0.62, 0.14]], [[0.06, -0.16, 0.14], [0.08, -0.74, 0.12]]],
  kids: [leg(-1), leg(1), {
    name: 'chest', at: [0, 0.94, 0],
    faces: [
      ...block([1.04, 0.84, 0.6], from(STEEL), { top: 1.1, foot: 0.72, cut: 0.22 }), ...block([0.6, 0.12, 0.3], from(DARK)).map(([c, ...p]) => [c, ...p.map(([x, y, z]) => [x, y + 0.46, z])]),
      ...block([0.52, 0.42, 0.06], from(DARK)).map(([c, ...p]) => [c, ...p.map(([x, y, z]) => [x, y - 0.03, z + 0.31])]),
      ...[-1, 1].flatMap((s) => limb([s * 0.42, -0.3, 0.24], [s * 0.5, 0.3, 0.27], 0.03, from(JOINT))),
    ],
    wires: [[[-0.44, 0.36, 0.31], [0.44, 0.36, 0.31]], [[-0.3, -0.36, 0.28], [0.3, -0.36, 0.28]]],
    kids: [arm(-1), arm(1), { name: 'grille', at: [0, -0.03, 0.345], glow: [-0.13, -0.065, 0, 0.065, 0.13].flatMap((y) => plate([-0.19, y - 0.016], [0.19, y + 0.016], 0, '#ecc48f')) }, {
      name: 'neck', at: [0, 0.5, 0], faces: [...limb([0, 0, 0], [0, 0.26, 0], 0.08, from(STEEL), { n: 8 }), ...limb([0, 0.08, 0], [0, 0.14, 0], 0.12, from(JOINT), { n: 8 })],
      kids: [{
        name: 'head', at: [0, 0.52, 0.02],
        faces: [
          ...block([0.5, 0.62, 0.46], from(STEEL, 1), { cut: 0.14, top: 1.04, foot: 0.86 }), ...block([0.4, 0.2, 0.05], from(DARK)).map(([c, ...p]) => [c, ...p.map(([x, y, z]) => [x, y + 0.06, z + 0.225])]),
          ...block([0.28, 0.13, 0.05], from(DARK)).map(([c, ...p]) => [c, ...p.map(([x, y, z]) => [x, y - 0.17, z + 0.21])]),
          ...[-1, 1].flatMap((s) => [...limb([s * 0.24, 0.02, 0], [s * 0.32, 0.02, 0], 0.13, from(STEEL), { n: 10 }), ...limb([s * 0.32, 0.02, 0], [s * 0.35, 0.02, 0], 0.075, from(JOINT), { n: 8 })]),
          ...limb([0.17, 0.3, -0.1], [0.17, 0.52, -0.1], 0.012, from(JOINT), { n: 5 }),
        ],
        kids: [{ name: 'eyes', at: [0, 0.06, 0.256], glow: [-0.095, 0.095].flatMap((x) => [...disc([x, 0, 0], 0.062, '#ecc48f'), ...disc([x, 0, 0.003], 0.034, '#f7f9fa')]) }],
      }],
    }],
  }],
};

const wall = (x, z) => clamp((Math.abs(x + Math.sin(z * 0.45) * 0.9) - 2.6 + z * 0.05) / 6.5); // 0 on the valley floor, 1 high up
const high = (x, z) => -0.05 + wall(x, z) ** 1.25 * 6.4 + Math.sin(x * 1.3 + z * 0.7) * 0.1;
/** Pale only round the robot; everything the words stand on stays close to the night. */
const tint = (x, z, roll) => mix(['#b4c3ca', '#cbd3d4', '#dfe3e2', '#bfc4c4'][Math.floor(roll * 4) % 4], '#0f1b22',
  clamp(0.4 + Math.hypot(x, (z - HERE) * 0.55) * 0.105 + wall(x, z) * 0.2 + ((roll * 7) % 1) * 0.05, 0, 0.88));
export const VALLEY = field({ wide: 44, near: 6.5, far: -17, nx: 48, nz: 26, seed: 11, high, tint });

/** Drawn from the same facets, for scripts/draw-robots.mjs. */
export function walkerStill(w, h) {
  const shift = place(w / h);
  const { faces, glow, wires } = flatten({ ...WALKER, at: [shift, HIP, HERE] });
  const down = sink(w / h);
  const view = { eye: VIEW.eye.map((v, i) => (i === 1 ? v - down : v)), look: VIEW.look.map((v, i) => (i === 1 ? v - down : v)) };
  return still([{ faces: move(VALLEY, ([x, y, z]) => [x + shift, y, z]), sort: true }, { faces, sort: true }, { faces: glow, flat: true }, { lines: wires, colour: '#ecc48f' }], { ...view, w, h, light: LIGHT });
}
/** How far the valley and the robot move to the right: clear of the words on a wide window, not at all on a narrow one. */
const place = (aspect) => (aspect > 1.05 ? 0.4 * aspect * Math.tan((FOV * Math.PI) / 360) * VIEW.eye[2] : 0);
/** On a narrow window the words take the lower half, so the robot moves up. */
const sink = (aspect) => (aspect > 1.05 ? 0 : 0.3);

/** `state.current`: { at, held }. `at` is the scroll through the hero, `held` stops all movement. */
export default function build(kit, state) {
  const { scene, camera } = kit.stand(LIGHT);
  const steel = kit.keep(new kit.T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.4, metalness: 0.3 }));
  const { root, joints: j, lamps } = raise(kit, WALKER, { material: steel });
  const valley = kit.solid(VALLEY);
  scene.add(valley, root);
  const s = { way: { x: 0, v: 0 }, px: { x: 0, v: 0 }, py: { x: 0, v: 0 }, scroll: { x: state.current.at, v: 0 } };
  let t = 0;
  let shift = 0;
  let down = 0;
  let speed = 0;
  let blink = 3;
  return {
    scene, camera,
    size(w, h) { camera.aspect = w / h; shift = place(w / h); down = sink(w / h); valley.position.x = shift; camera.updateProjectionMatrix(); },
    frame({ dt, pointer }) {
      const { at, held } = state.current;
      if (held) dt = 0.0001;
      t += dt;
      const before = s.way.x;
      const goal = (HERE - FAR) * smooth(t / 6.5) + ON * follow(s.scroll, at, 0.5, dt);
      const way = follow(s.way, goal, 0.25, dt);
      speed = lerp(speed, clamp(Math.abs(way - before) / dt / 1.1), 1 - Math.exp(-dt * 5)); // 0 standing, 1 walking
      const beat = (way / STEP) * Math.PI;
      const idle = 1 - speed;
      const breath = Math.sin(t * 1.25);
      root.position.set(shift + Math.sin(beat) * 0.05 * speed, HIP - 0.06 * speed * Math.abs(Math.cos(beat)) + breath * 0.008 * idle, FAR + way);
      root.rotation.set(0.05 * speed, lerp(-0.3, -0.06, speed), Math.sin(beat) * 0.025 * speed + Math.sin(t * 0.5) * 0.012 * idle);
      for (const [name, sign] of [['left', 1], ['right', -1]]) {
        const swing = Math.sin(beat) * sign;
        const lift = Math.max(0, Math.cos(beat) * sign);
        j[`${name}Leg`].rotation.x = -swing * 0.42 * speed - lift * 0.3 * speed;
        j[`${name}Knee`].rotation.x = (lift * 0.85 + 0.08) * speed;
        j[`${name}Arm`].rotation.x = swing * 0.34 * speed + Math.sin(t * 0.8 + sign) * 0.035 * idle;
        j[`${name}Elbow`].rotation.x = -0.22 - 0.25 * speed - Math.sin(t * 0.6 + sign * 2) * 0.05 * idle;
        j[`${name}Hand`].rotation.z = Math.sin(t * 0.9 + sign) * 0.09;
      }
      j.chest.rotation.set(breath * 0.012, Math.sin(beat) * 0.09 * speed + Math.sin(t * 0.4) * 0.05 * idle, 0);
      const [px, py] = [follow(s.px, pointer.x, 0.45, dt), follow(s.py, pointer.y, 0.45, dt)];
      j.head.rotation.set(py * 0.22 - 0.02, px * 0.6 + Math.sin(t * 0.33) * 0.16 + 0.12, Math.sin(t * 0.47) * 0.04);
      blink -= dt;
      if (blink < -0.14) blink = 2.4 + Math.abs(Math.sin(t * 7)) * 4;
      j.eyes.scale.y = blink < 0 ? 0.12 : 1;
      lamps.grille.material.color.setScalar(0.62 + 0.38 * Math.sin(t * 1.7) ** 2);
      camera.position.set(px * 0.35, VIEW.eye[1] - down - py * 0.12, VIEW.eye[2]);
      camera.lookAt(0, VIEW.look[1] - down, 0);
    },
  };
}
