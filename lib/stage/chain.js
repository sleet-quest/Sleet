// "The record": four blocks of ice joined by copper links. Change one, and the links after it open.
import { clamp, follow, lerp, smooth } from '../motion.js';
import { box, clip, COPPER, cross, dice, ICE, loft, NIGHT, placed, SNOW, sub, unit, volume } from './solid.js';
import { still } from './still.js';

const GAP = 2.55; // from one block to the next
const FLOOR = -1.35;
const BROKEN = 1; // block 2
const TILT = (6 * Math.PI) / 180;
const SWING = 1.15; // how far an open link stands open, in radians
const SAG = 0.05;
const curve = (x) => SAG * x * x;
const lean = (x) => Math.atan(2 * SAG * x);

const BLOCKS = [-1.5, -0.5, 0.5, 1.5].map((n) => n * GAP);
const LINKS = [-1, 0, 1].map((n) => n * GAP); // each stands between a block and the next
const VIEW = { height: 0.6, look: 0.12, far: 7.1 };

const outline = [[-0.55, 0.42], [0.05, 0.47], [0.58, 0.42], [0.74, 0.24], [0.74, -0.24], [0.56, -0.42], [-0.56, -0.42], [-0.74, -0.24], [-0.74, 0.24]];
const SPLIT = { n: unit([1, 0.3, 0.12]), d: 0.1 };

/** One block about its own middle, with its tally marks and the snow on top. The one that breaks is two halves that fit together. */
function block(k) {
  const roll = dice(41 + k * 13);
  const level = (y, scale, rough) => outline.map(([x, z]) => [x * scale + (roll() - 0.5) * rough, y + (roll() - 0.5) * rough, z * scale + (roll() - 0.5) * rough * 0.7]);
  const ice = loft([level(-0.5, 0.9, 0.03), level(-0.16, 1.02, 0.12), level(0.2, 1.02, 0.12), level(0.5, 0.92, 0.03)], (r, i, j) => ICE[(r * 3 + i * 2 + j + k) % ICE.length]);
  const cap = loft([level(0.49, 0.95, 0.01), level(0.56, 0.96, 0.03), level(0.62, 0.8, 0.05)], (r, i, j) => [SNOW, '#eef2f3', '#dfe3e2'][(i + j + r) % 3 ? 0 : 1]);
  const half = (faces, side, colour) => clip(faces, side ? SPLIT.n.map((v) => -v) : SPLIT.n, side ? -SPLIT.d : SPLIT.d, colour);
  const tally = Array.from({ length: k + 1 }, (_, i) => box([-0.5 + i * 0.12, -0.2, 0.38], [-0.45 + i * 0.12, 0.08, 0.535], (r, a) => COPPER[(a + i) % 2 ? 1 : 3])).flat();
  const lug = (side) => box([side < 0 ? -0.93 : 0.68, -0.09, -0.07], [side < 0 ? -0.68 : 0.93, 0.09, 0.07], (r, i, j) => COPPER[(i + j) % 3]);
  if (k !== BROKEN) return [[...ice, ...cap, ...tally, ...lug(-1), ...lug(1)]];
  return [
    [...half(ice, 0, '#dfe3e2'), ...half(cap, 0, SNOW), ...tally, ...lug(-1)],
    [...half(ice, 1, '#cbd3d4'), ...half(cap, 1, SNOW), ...lug(1)],
  ];
}

const facesOut = (faces) => (volume(faces) < 0 ? faces.map(([c, ...p]) => [c, ...p.reverse()]) : faces);
/** Straight copper pieces with a square section along a line in the x-y plane. */
function rod(line, r, shift = 0) {
  return line.slice(1).flatMap((b, s) => {
    const a = line[s];
    const along = unit(sub(b, a));
    const side = cross(along, [0, 0, 1]);
    const end = (p, push) => [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([u, v]) => [0, 1, 2].map((i) => p[i] + (side[i] * u + (i === 2 ? v : 0)) * r + along[i] * push));
    return facesOut(loft([end(a, -r * 0.4), end(b, r * 0.4)], (q, i) => ['#b26321', '#c67f3a', '#954611', '#b26321'][(s + shift + i) % 4]));
  });
}
const [LX, LY, LC] = [0.52, 0.27, 0.17];
const HINGE = [-LX + LC, LY, 0];
const BODY = [HINGE, [-LX, LY - LC, 0], [-LX, -LY + LC, 0], [-LX + LC, -LY, 0], [LX - LC, -LY, 0], [LX, -LY + LC, 0], [LX, LY - LC, 0], [LX - LC * 0.7, LY, 0]];
/** A link: the copper body, and the gate that closes its upper side, about its own hinge. */
const LINK = rod(BODY, 0.062);
const GATE = [...rod([[0, 0, 0], [2 * (LX - LC) + 0.05, 0, 0]], 0.058, 3)];
const GILT = BODY.slice(1).map((b, i) => [BODY[i], b].map(([x, y]) => [x * 1.02, y * 1.04, 0.066]));
const GATE_GILT = [[[0, 0.03, 0.062], [2 * (LX - LC), 0.03, 0.062]]];

const DRIFT = (() => {
  const roll = dice(67);
  const [nx, nz] = [34, 7];
  const grid = Array.from({ length: nz + 1 }, (_, j) => Array.from({ length: nx + 1 }, (_, i) => {
    const z = 5 - (j / nz) * 8 + (roll() - 0.5) * 0.4;
    return [(i / nx - 0.5) * 30 + (roll() - 0.5) * 0.4, FLOOR + (z < -1.2 ? 0.3 * roll() : -0.12 * roll()), z];
  }));
  const faces = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const [a, b, c, d] = [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]];
    const tint = () => [SNOW, '#eef2f3', '#dfe3e2'][Math.floor(roll() * 3)];
    faces.push([tint(), a, b, c], [tint(), a, c, d]);
  }
  return faces;
})();
const PARTS = BLOCKS.map((_, k) => block(k));
const shadow = (x, scale, y) => {
  const line = outline.map(([a, z]) => [x + a * scale, FLOOR + y, z * scale]);
  return line.slice(1, -1).map((_, i) => [NIGHT, line[0], line[i + 1], line[i + 2]]);
};
const SHADOWS = [[1.35, 0.012, 0.1], [1.1, 0.02, 0.12], [0.85, 0.028, 0.14]].map(([scale, y, dark]) => [BLOCKS.flatMap((x) => shadow(x, scale, y)), dark]);
/** The chain goes on upwards at both ends, out of the picture. */
const ENDS = [-1, 1].flatMap((side) => [2, 2.42, 2.84, 3.26].map((n, i) => ({ x: side * n * GAP, lean: lean(side * n * GAP), scale: i ? 0.95 : 1 })));

/** How each piece stands when `broken` goes from 0 to 1. */
const halves = (k, side, broken) => {
  const x = BLOCKS[k];
  const own = k === BROKEN ? broken : 0;
  const after = k > BROKEN ? broken : 0;
  return {
    x: x + own * (side ? 0.09 : -0.02) + after * 0.1, y: curve(x) + own * (side ? -0.07 : 0.01) - after * 0.05,
    lean: lean(x) + own * (side ? -0.1 : 0.035),
  };
};
const link = (i, broken) => ({ x: LINKS[i] + (i >= BROKEN ? broken * 0.05 : 0), y: curve(LINKS[i]) - (i >= BROKEN ? broken * 0.05 : 0), lean: lean(LINKS[i]) });

/** The whole chain, closed or broken, seen from its middle. */
export function chainStill(broken, w, h) {
  const b = broken ? 1 : 0;
  const layers = [{ faces: DRIFT, sort: true }, ...SHADOWS.map(([faces, opacity]) => ({ faces, opacity, flat: true }))];
  PARTS.forEach((pair, k) => pair.forEach((faces, side) => layers.push({ faces: placed(faces, halves(k, side, b)), sort: true })));
  ENDS.forEach((at) => layers.push({ faces: placed([...LINK, ...placed(GATE, { x: HINGE[0], y: HINGE[1] })], { ...at, y: curve(at.x) }), sort: true }));
  LINKS.forEach((_, i) => {
    const open = i >= BROKEN ? b : 0;
    layers.push({ faces: placed([...LINK, ...placed(GATE, { x: HINGE[0], y: HINGE[1], lean: open * SWING })], link(i, b)), sort: true });
  });
  return still(layers, { eye: [0, VIEW.height, VIEW.far], look: [0, VIEW.look, 0], w, h });
}

/** `state.current`: { at, broken }. `at` is how far the section has scrolled by, 0 to 1. */
export default function build(kit, state) {
  const { scene, camera } = kit.stand();
  const { Group } = kit.T;
  const all = new Group();
  scene.add(all);
  all.add(kit.solid(DRIFT), ...SHADOWS.map(([faces, dark]) => kit.shade(faces, dark)));

  const ice = PARTS.map((pair) => pair.map((faces) => { const m = kit.solid(faces); all.add(m); return m; }));
  const chain = (x) => {
    const group = new Group();
    const gate = new Group();
    gate.position.set(...HINGE);
    gate.add(kit.solid(GATE), kit.lines(GATE_GILT, '#ecc48f'));
    group.add(kit.solid(LINK), kit.lines(GILT, '#ecc48f'), gate);
    group.position.set(x, curve(x), 0);
    group.rotation.z = lean(x);
    all.add(group);
    return { group, gate, open: { x: 1, v: 0 } };
  };
  const links = LINKS.map(chain);
  for (const at of ENDS) chain(at.x).group.scale.setScalar(at.scale);

  const springs = { at: { x: state.current.at, v: 0 }, broken: { x: Number(state.current.broken), v: 0 }, eye: { x: 0, v: 0 }, px: { x: 0, v: 0 }, py: { x: 0, v: 0 } };
  let fresh = true;
  let aspect = 1;
  const set = (thing, { x, y, lean: z }) => {
    thing.position.set(x, y, 0);
    thing.rotation.z = z;
  };

  return {
    scene,
    camera,
    size(w, h) {
      aspect = w / h;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    },
    frame({ dt, gap, pointer }) {
      const s = state.current;
      if (gap > 1 || fresh) Object.assign(springs.at, { x: s.at, v: 0 });
      const at = follow(springs.at, s.at, 0.35, dt);
      const broken = follow(springs.broken, Number(s.broken), 0.45, dt);
      ice.forEach((pair, k) => pair.forEach((mesh, side) => set(mesh, halves(k, side, broken))));
      links.forEach((l, i) => {
        set(l.group, link(i, broken));
        const shut = smooth((at - 0.14 - i * 0.24) / 0.2); // one after the other
        const wait = (i - BROKEN) * 0.3; // the break runs along the chain
        const cracked = i >= BROKEN ? smooth((broken - wait) / (1 - wait)) : 0;
        l.gate.rotation.z = SWING * Math.max(1 - shut, cracked);
      });
      const near = aspect > 1.9 ? 1 : 1.18;
      const reach = Math.max(1.25, BLOCKS[3] + 0.9 - VIEW.far * near * 0.2309 * aspect); // as far as the outer blocks need
      // on a narrow screen block 2 may be out of the picture when its button is pressed
      const want = s.broken ? clamp(lerp(-reach, reach, at), -1.9, aspect > 1.9 ? 0.6 : 0.2) : lerp(-reach, reach, at);
      if (gap > 1 || fresh) Object.assign(springs.eye, { x: want, v: 0 });
      const x = follow(springs.eye, want, 0.5, dt);
      fresh = false;
      const px = follow(springs.px, pointer.x * TILT, 0.5, dt);
      const py = follow(springs.py, pointer.y * TILT * 0.4, 0.5, dt);
      const far = VIEW.far * near;
      camera.position.set(x + Math.sin(px) * far, VIEW.height + Math.sin(py) * far, Math.cos(px) * far);
      camera.lookAt(x, VIEW.look, 0);
    },
  };
}
