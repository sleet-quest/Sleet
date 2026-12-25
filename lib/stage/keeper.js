// The middle of the page: a robot that holds one large snowflake over its open hand, inside a cage of light and copper orbits.
import { clamp, follow, lerp, smooth } from '../motion.js';
import { block, DARK, disc, drum, field, flatten, from, JOINT, limb, raise } from './rig.js';
import { dice, ICE, loft, mix, move, ring } from './solid.js';
import { still } from './still.js';

const LIGHT = {
  key: { colour: '#e6eff3', power: 2.1, from: [-2.4, 4.6, 3.6] },
  fill: { sky: '#cbd3d4', ground: '#1b2c36', power: 1.3 },
  copper: { colour: '#c67f3a', power: 7, reach: 7, at: [0.15, 1.5, 1.9] }, // the flake lights the face
};
const VIEW = { eye: [0, 1.15, 12], look: [0, 1.0, 0] };
const SHELL = [0.2, 0.27, 0.15, 0.33, 0.23].map((t) => mix('#1b2c36', '#cbd3d4', t));
const shift = (faces, [x, y, z]) => move(faces, ([a, b, c]) => [a + x, b + y, c + z]);

/** The circuits of the figure: a path on the surface, as wires. */
const trace = (points) => points.slice(1).map((p, i) => [points[i], p]);
const round = (r, y, deg) => [Math.sin((deg * Math.PI) / 180) * r, y, Math.cos((deg * Math.PI) / 180) * r];

const HEAD = [[-0.62, 0.34], [-0.42, 0.47], [-0.12, 0.58], [0.16, 0.6], [0.4, 0.5], [0.57, 0.31], [0.66, 0.1]];
const dome = loft(HEAD.map(([y, r]) => ring(14, y, (a) => r * (1 + 0.1 * Math.max(0, -Math.sin(a))))), from(SHELL));
const at = (y, deg, out = 1.02) => {
  const i = Math.max(0, HEAD.findIndex(([h]) => h > y) - 1);
  const [[y0, r0], [y1, r1]] = [HEAD[i], HEAD[i + 1]];
  const face = 1 + 0.1 * Math.max(0, Math.cos((deg * Math.PI) / 180)); // the dome is fuller at the front
  return round(lerp(r0, r1, (y - y0) / (y1 - y0)) * out * face, y, deg);
};
const headWires = [
  [[0.5, 20], [0.36, 20], [0.3, 34], [0.24, 50]], [[0.52, -30], [0.38, -30], [0.28, -48]], [[-0.2, 14], [-0.34, 14], [-0.44, 4], [-0.56, 4]],
  [[-0.2, -20], [-0.3, -28], [-0.5, -28]], [[-0.16, 44], [-0.3, 44], [-0.4, 56], [-0.52, 56]], [[0.42, 70], [0.28, 70], [0.2, 84]], [[-0.2, -52], [-0.36, -52], [-0.46, -64]],
].map((line) => line.map(([y, deg]) => at(y, deg, 1.03)));
const visor = Array.from({ length: 10 }, (_, i) => [-62 + i * 12.4, -62 + (i + 1) * 12.4]).flatMap(([a, b]) => {
  const q = [at(-0.05, a, 1.05), at(-0.05, b, 1.05), at(0.19, b, 1.05), at(0.19, a, 1.05)];
  return [['#0a1319', q[0], q[1], q[2]], ['#0a1319', q[0], q[2], q[3]]];
});
const slit = Array.from({ length: 6 }, (_, i) => [-36 + i * 12, -36 + (i + 1) * 12]).flatMap(([a, b]) => {
  const q = [at(0.05, a, 1.075), at(0.05, b, 1.075), at(0.1, b, 1.075), at(0.1, a, 1.075)];
  return [['#ecc48f', q[0], q[1], q[2]], ['#ecc48f', q[0], q[2], q[3]]];
});

const finger = (x, z, turn, long) => ({ at: [x, 0.03, z], turn, faces: [
  ...limb([0, 0, 0], [-long, 0, 0], 0.036, from(SHELL), { n: 6 }), ...limb([-long, 0, 0], [-long * 1.75, 0.07, 0], 0.03, from(SHELL, 2), { n: 6, end: 0.016 }),
] });
/** Reaches along -x; the palm looks up. */
const reach = (upper, fore, hand) => ({
  name: 'reach', at: [-0.98, 0.42, 0.06], turn: [-0.108, 1.231, 1.123],
  faces: [...shift(drum(0.3, 0.3, { n: 12 }), [0.02, 0, 0]), ...limb([-0.12, 0, 0], [-upper, 0, 0], 0.18, from(SHELL), { n: 9, end: 0.135 })],
  wires: [trace([[-0.3, 0.12, 0.13], [-0.5, 0.12, 0.13], [-0.58, 0.06, 0.15], [-0.86, 0.05, 0.14]]), trace([[-0.36, 0.0, 0.185], [-0.62, -0.03, 0.175], [-0.7, -0.08, 0.15]])].flat(),
  kids: [{
    name: 'fore', at: [-upper, 0, 0], turn: [0, 0, -1.325],
    faces: [...limb([0, 0, -0.17], [0, 0, 0.17], 0.165, from(JOINT), { n: 10 }), ...limb([0, 0, -0.2], [0, 0, 0.2], 0.09, from(DARK), { n: 8 }), ...limb([-0.1, 0, 0], [-fore, 0, 0], 0.145, from(SHELL, 1), { n: 9, end: 0.085 })],
    wires: [trace([[-0.24, 0.1, 0.1], [-0.44, 0.09, 0.1], [-0.52, 0.03, 0.12], [-0.84, 0.02, 0.1]])].flat(),
    kids: [{
      name: 'palm', at: [-fore, 0, 0], turn: [0.107, -0.269, 0.262],
      faces: [...limb([0.05, 0, 0], [-0.05, 0, 0], 0.1, from(JOINT), { n: 8 }), ...shift(block([hand, 0.09, 0.3], from(SHELL)), [-hand / 2 - 0.04, 0, 0])],
      kids: [finger(-hand - 0.02, -0.11, [0, -0.16, -0.34], 0.17), finger(-hand - 0.04, -0.035, [0, -0.05, -0.3], 0.19), finger(-hand - 0.04, 0.04, [0, 0.06, -0.3], 0.19), finger(-hand - 0.02, 0.115, [0, 0.18, -0.36], 0.16), finger(-0.14, 0.16, [0, 0.95, -0.55], 0.13)],
    }],
  }],
});
export const KEEPER = {
  name: 'body', at: [1.36, 0.02, 0], turn: [0, -0.5, 0],
  faces: [
    ...loft([[-1.9, 0.5, 0.36], [-1.2, 0.52, 0.38], [-0.62, 0.66, 0.44], [0.0, 0.84, 0.5], [0.42, 0.86, 0.46], [0.66, 0.6, 0.36], [0.76, 0.26, 0.24]].map(([y, w, d]) => ring(14, y, (a) => 1 / Math.hypot(Math.cos(a) / w, Math.sin(a) / d))), from(SHELL, 1)),
    ...limb([0, 0.7, 0], [0, 1.02, 0], 0.17, from(DARK), { n: 10 }), ...[0.8, 0.9].flatMap((y) => limb([0, y, 0], [0, y + 0.045, 0], 0.2, from(JOINT), { n: 10 })),
    // the arm that hangs down
    ...shift(drum(0.27, 0.28, { n: 12 }), [0.95, 0.4, 0]), ...limb([1.02, 0.3, 0], [1.14, -0.62, 0.04], 0.165, from(SHELL), { n: 9, end: 0.12 }),
    ...limb([1.14, -0.62, -0.13], [1.14, -0.62, 0.21], 0.14, from(JOINT), { n: 9 }), ...limb([1.14, -0.7, 0.04], [1.02, -1.8, 0.34], 0.125, from(SHELL, 2), { n: 9, end: 0.09 }),
  ],
  wires: [
    trace([[-0.5, 0.3, 0.42], [-0.3, 0.3, 0.47], [-0.22, 0.2, 0.5], [-0.22, -0.1, 0.5]]), trace([[0.5, 0.34, 0.41], [0.26, 0.34, 0.47], [0.16, 0.22, 0.51], [0.16, -0.24, 0.48]]),
    trace([[0.56, 0.08, 0.41], [0.4, -0.04, 0.45], [0.4, -0.36, 0.42]]), trace([[-0.48, -0.02, 0.43], [-0.38, -0.12, 0.45], [-0.38, -0.44, 0.41]]),
  ].flat(),
  kids: [reach(1.06, 1.06, 0.26), { name: 'core', at: [-0.02, 0.06, 0.515], glow: disc([0, 0, 0], 0.075, '#ecc48f', 6) }, {
    name: 'head', at: [0, 1.56, 0.02], turn: [0.1, -0.12, 0], faces: [
      ...dome, ...[-1, 1].flatMap((s) => [...limb([s * 0.54, 0.05, -0.04], [s * 0.66, 0.05, -0.04], 0.2, from(JOINT), { n: 12 }), ...limb([s * 0.66, 0.05, -0.04], [s * 0.7, 0.05, -0.04], 0.12, from(DARK), { n: 10 })]),
    ],
    wires: headWires.flatMap(trace), glow: visor, kids: [{ name: 'slit', glow: slit }],
  }],
};

const ORB = [-0.83, 1.06, 0.72]; // right over the palm, which the three turns above put at [-0.83, -0.14, 0.72]
const ARMS = Array.from({ length: 6 }, (_, i) => (i / 6) * Math.PI * 2);
/** One arm of the flake, up along y: a four-sided needle with three pairs of side needles. */
const ARM = [
  ...limb([0, 0.13, 0], [0, 0.5, 0], 0.042, from(ICE), { n: 4, end: 0.05 }), ...limb([0, 0.5, 0], [0, 0.76, 0], 0.05, from(ICE, 2), { n: 4, end: 0.004 }),
  ...[[0.25, 0.15], [0.39, 0.22], [0.54, 0.13]].flatMap(([y, long]) => [-1, 1].flatMap((s) => limb([0, y, 0], [s * long * 0.87, y + long * 0.5, 0], 0.034, from(ICE, s + 2), { n: 4, end: 0.004 }))),
];
const VEIN = [[[0, 0.14, 0.05], [0, 0.72, 0.02]]];
const HUB = loft([ring(6, -0.1, 0.05), ring(6, -0.035, 0.16), ring(6, 0.035, 0.16), ring(6, 0.1, 0.05)], from(JOINT)).map(([c, ...p]) => [c, ...p.map(([x, y, z]) => [x, -z, y])]);

const CAGE = 0.98;
/** A geodesic cage: an icosahedron split once, its corners pushed out to a sphere. */
const MESH = (() => {
  const g = (1 + Math.sqrt(5)) / 2;
  const corner = [[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]];
  const out = (p) => { const l = Math.hypot(...p); return p.map((v) => (v / l) * CAGE); };
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const mids = [];
  corner.forEach((a, i) => corner.slice(i + 1).forEach((b) => { if (near(a, b) < 2.01) mids.push(a.map((v, k) => (v + b[k]) / 2)); }));
  const all = [...corner, ...mids].map(out);
  const lines = [];
  all.forEach((a, i) => all.slice(i + 1).forEach((b) => { if (near(a, b) < CAGE * 0.64) lines.push([a, b]); }));
  return lines;
})();
const orbit = (r, wide, n = 56) => Array.from({ length: n }, (_, i) => {
  const p = (k, q) => [Math.cos((k / n) * Math.PI * 2) * q, 0, Math.sin((k / n) * Math.PI * 2) * q];
  const [a, b, c, d] = [p(i, r - wide), p(i, r + wide), p(i + 1, r + wide), p(i + 1, r - wide)];
  const colour = JOINT[i % 2 ? 1 : 3];
  return [[colour, a, b, c], [colour, a, c, d]];
}).flat();
const ORBITS = [{ r: 1.13, turn: [0.32, 0, 0.18], pace: 0.5 }, { r: 1.24, turn: [-0.42, 0, -0.5], pace: -0.36 }, { r: 1.34, turn: [0.16, 0, 1.12], pace: 0.27 }];
const bead = (r) => limb([r, -0.034, 0], [r, 0.034, 0], 0.034, () => '#f7f9fa', { n: 7 });

const high = (x, z) => -1.75 + clamp((Math.abs(x) - 3.4) / 9) ** 1.4 * 3.4 + Math.sin(x * 0.8 + z) * 0.12 + clamp((-z - 4) / 10) * 0.9;
const tint = (x, z, roll) => mix(['#b4c3ca', '#cbd3d4', '#dfe3e2', '#bfc4c4'][Math.floor(roll * 4) % 4], '#0f1b22', clamp(0.36 + Math.hypot(x * 0.8, z * 0.6 - 1) * 0.07 + ((roll * 7) % 1) * 0.06, 0, 0.9));
export const PLAIN = field({ wide: 38, near: 9, far: -15, nx: 36, nz: 21, seed: 29, high, tint });
/** Points of light on a sphere round the flake, as in a hologram. */
const DUST = (() => {
  const roll = dice(77);
  return Array.from({ length: 220 }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / 220;
    const r = Math.sqrt(1 - y * y);
    const a = i * 2.39996;
    return { way: [Math.cos(a) * r, y, Math.sin(a) * r], far: 1.42 + roll() ** 2 * 0.9, size: 0.008 + roll() * 0.012, pace: 0.4 + roll() };
  });
})();
const speck = ({ way, far, size }) => { const p = way.map((v) => v * far); return [['#ecc48f', [p[0] - size, p[1], p[2]], [p[0], p[1] - size, p[2]], [p[0] + size, p[1], p[2]]], ['#ecc48f', [p[0] - size, p[1], p[2]], [p[0] + size, p[1], p[2]], [p[0], p[1] + size, p[2]]]]; };

const zoom = (aspect) => Math.max(1, 1.5 / aspect); // steps back on a narrow window so nothing is cut off
export function keeperStill(w, h) {
  const { faces, glow, wires } = flatten(KEEPER);
  const orb = (kids) => flatten({ at: ORB, kids });
  const hoops = orb(ORBITS.map(({ r, turn }) => ({ turn, glow: [...orbit(r, 0.011), ...bead(r)] })));
  const cage = orb([{ wires: MESH, glow: DUST.flatMap(speck) }]);
  const mark = orb([{ turn: [0.1, 0.35, 0], faces: HUB, kids: ARMS.map((a) => ({ turn: [0, 0, a], faces: ARM, wires: VEIN })) }]);
  const k = zoom(w / h);
  return still([{ faces: PLAIN, sort: true }, { faces, sort: true }, { lines: wires, colour: '#c67f3a' }, { faces: glow, flat: true },
    { faces: mark.faces, sort: true, both: true }, { lines: mark.wires, colour: '#ecc48f' }, { lines: cage.wires, colour: '#48565d' }, { faces: [...hoops.glow, ...cage.glow], flat: true, both: true }],
  { eye: VIEW.eye.map((v, i) => (i === 2 ? v * k : v)), look: VIEW.look, w, h, light: LIGHT });
}

/** `state.current`: { at, held }. `at` goes 0 to 1 while the band is on screen: the flake opens in the middle and closes again. */
export default function build(kit, state) {
  const { T } = kit;
  const { scene, camera } = kit.stand(LIGHT);
  const shell = kit.keep(new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.38, metalness: 0.25 }));
  const ice = kit.keep(new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.3, metalness: 0.08, side: T.DoubleSide }));
  const { root, joints: j, lamps } = raise(kit, KEEPER, { material: shell, wire: '#c67f3a' });
  const orb = new T.Group();
  orb.position.set(...ORB);
  const mark = new T.Group();
  mark.add(kit.solid(HUB, ice));
  const arms = ARMS.map((a) => {
    const spoke = new T.Group();
    spoke.rotation.z = a;
    const arm = kit.solid(ARM, ice);
    arm.add(kit.lines(VEIN, '#ecc48f'));
    spoke.add(arm);
    mark.add(spoke);
    return arm;
  });
  const cage = kit.lines(MESH, '#b4c3ca');
  Object.assign(cage.material, { transparent: true, opacity: 0.3, depthWrite: false });
  const hoops = ORBITS.map(({ r, turn, pace }) => {
    const tilt = new T.Group();
    tilt.rotation.set(...turn);
    const hoop = kit.plain([...orbit(r, 0.011), ...bead(r)]);
    hoop.material.side = T.DoubleSide;
    tilt.add(hoop);
    orb.add(tilt);
    return { hoop, pace };
  });
  const dust = kit.plain(DUST.flatMap(speck));
  Object.assign(dust.material, { side: T.DoubleSide, transparent: true, opacity: 0.8, depthWrite: false });
  orb.add(mark, cage, dust);

  // sparks that run along the circuits
  const sparks = headWires.map((line, i) => {
    const m = kit.plain(limb([0, 0, -0.012], [0, 0, 0.012], 0.02, () => '#f7f9fa', { n: 6 }));
    j.head.add(m);
    return { m, line, off: i * 0.37 };
  });
  scene.add(kit.solid(PLAIN), root, orb);

  const s = { at: { x: state.current.at, v: 0 }, px: { x: 0, v: 0 }, py: { x: 0, v: 0 } };
  let t = 0;
  return {
    scene, camera,
    size(w, h) { camera.aspect = w / h; camera.userData.zoom = zoom(w / h); camera.updateProjectionMatrix(); },
    frame({ dt, gap, pointer }) {
      if (state.current.held) dt = 0.0001;
      t += dt;
      if (gap > 1) Object.assign(s.at, { x: state.current.at, v: 0 });
      const at = follow(s.at, state.current.at, 0.45, dt);
      const [px, py] = [follow(s.px, pointer.x, 0.5, dt), follow(s.py, pointer.y, 0.5, dt)];
      const open = smooth((at - 0.2) / 0.25) * (1 - smooth((at - 0.62) / 0.25));
      const float = Math.sin(t * 0.9) * 0.05;

      root.position.y = KEEPER.at[1] + Math.sin(t * 1.1) * 0.012;
      root.rotation.y = KEEPER.turn[1] + Math.sin(t * 0.35) * 0.03 + px * 0.05;
      j.reach.rotation.z = 1.123 - float * 0.5;
      j.fore.rotation.z = -1.325 + float;
      j.palm.rotation.z = 0.262 - float * 0.5 + Math.sin(t * 0.7) * 0.03;
      j.head.rotation.set(0.1 + py * 0.12 + float * 0.6, -0.12 + px * 0.3 + Math.sin(t * 0.3) * 0.07, Math.sin(t * 0.42) * 0.03);
      lamps.slit.material.color.setScalar(0.72 + 0.28 * Math.sin(t * 2.1) ** 2);
      lamps.core.material.color.setScalar(0.5 + 0.5 * Math.sin(t * 1.6) ** 2);

      orb.position.y = ORB[1] + float;
      mark.rotation.set(0.1, Math.sin(t * 0.45) * 0.55 + (at - 0.5) * 0.6, t * 0.1); // never edge on
      arms.forEach((arm, i) => {
        arm.position.y = open * 0.17;
        arm.rotation.y = open * Math.PI * (i % 2 ? 1 : -1);
      });
      cage.rotation.set(t * 0.06, -t * 0.12, 0);
      cage.scale.setScalar(1 + open * 0.1 + Math.sin(t * 1.3) * 0.008);
      dust.rotation.set(0, t * 0.05, 0.2);
      dust.scale.setScalar(0.92 + open * 0.16 + Math.sin(t * 0.8) * 0.015);
      for (const { hoop, pace } of hoops) hoop.rotation.y = t * pace * (1 + open * 1.4);
      for (const { m, line, off } of sparks) {
        const k = ((t * 0.32 + off) % 1) * 1.5 * (line.length - 1); // a third of the time it rests
        const i = Math.floor(k);
        m.visible = i < line.length - 1;
        if (m.visible) m.position.set(...line[i].map((v, a) => lerp(v, line[i + 1][a], k - i)));
      }
      camera.position.set(px * 0.4, VIEW.eye[1] - py * 0.15, VIEW.eye[2] * camera.userData.zoom);
      camera.lookAt(...VIEW.look);
    },
  };
}
