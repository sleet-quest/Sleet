// The Sleet mark as real geometry. Points were read off the logo artwork (1024 x 1024),
// then centred and scaled so the mark is about two units tall. The front matches the logo
// facet for facet; the back is a shallower mirror so the crystal can turn.

const U = (x, y, z) => [(x - 511) / 390, (514 - y) / 390, z];

const P = {
  apex: U(511, 127, 0.02),
  left: U(392, 450, 0.06),
  leftIn: U(410, 480, 0.13),
  mid: U(511, 333, 0.27),
  right: U(631, 450, 0.06),
  rightIn: U(599, 500, 0.13),
  foot: U(511, 658, 0.32),
  tip: U(511, 901, 0.04),

  sApex: U(356, 392, 0),
  sOut: U(271, 634, 0),
  sOutIn: U(313, 560, 0.1),
  sMid: U(360, 498, 0.16),
  sFoot: U(362, 652, 0.2),
  sIn: U(411, 540, -0.04),
};
const flip = ([x, y, z]) => [-x, y, z];
const M = Object.fromEntries(['sApex', 'sOut', 'sOutIn', 'sMid', 'sFoot', 'sIn'].map((k) => [k, flip(P[k])]));

// [colour, a, b, c]
const main = [
  ['#afa799', P.apex, P.left, P.leftIn],
  ['#dfe3e2', P.apex, P.leftIn, P.mid],
  ['#c3cacb', P.mid, P.leftIn, P.foot],
  ['#f7f9fa', P.apex, P.mid, P.rightIn],
  ['#e6eff3', P.apex, P.rightIn, P.right],
  ['#cbd3d4', P.mid, P.foot, P.rightIn],
  ['#b9c0c1', P.left, P.foot, P.leftIn],
  ['#dfe3e2', P.right, P.rightIn, P.foot],
];
const side = (s, mirror) => {
  const f = [
    ['#d5d8d6', s.sApex, s.sOut, s.sOutIn],
    ['#eef2f3', s.sApex, s.sOutIn, s.sMid],
    ['#bfc4c4', s.sOutIn, s.sOut, s.sFoot],
    ['#cbd3d4', s.sMid, s.sOutIn, s.sFoot],
    ['#f7f9fa', s.sApex, s.sMid, s.sIn],
    ['#c9d0d1', s.sMid, s.sFoot, s.sIn],
  ];
  return mirror ? f.map(([c, a, b, d]) => [c, a, d, b]) : f;
};
const base = [
  ['#561703', P.sOut, P.tip, P.sFoot],
  ['#a5561b', P.sFoot, P.tip, P.sIn],
  ['#b26321', P.sIn, P.tip, P.left],
  ['#6d2508', P.left, P.tip, P.foot],
  ['#cf812f', P.foot, P.tip, P.right],
  ['#b26321', P.right, P.tip, M.sIn],
  ['#77320d', M.sIn, P.tip, M.sFoot],
  ['#c0702a', M.sFoot, P.tip, M.sOut],
];
// the thin gilt lines
const edges = [
  [P.left, P.foot], [P.foot, P.right], [P.foot, P.tip],
  [P.left, P.tip], [P.right, P.tip],
  [P.sOut, P.sFoot], [P.sFoot, P.sIn], [P.sFoot, P.tip],
  [M.sOut, M.sFoot], [M.sFoot, M.sIn], [M.sFoot, P.tip],
];

const hex = (c) => [1, 3, 5].map((i) => (parseInt(c.slice(i, i + 2), 16) / 255) ** 2.2);

/**
 * Flat, non-indexed buffers for one part, front and back together.
 * Points in `rim` are shared by both faces, which closes the hull there.
 */
function part(facets, rim) {
  const position = [];
  const color = [];
  for (const back of [false, true]) {
    for (const [c, a, b, d] of facets) {
      const tri = back ? [a, d, b] : [a, b, d];
      const rgb = hex(c);
      for (const point of tri) {
        const [x, y, z] = point;
        position.push(x, y, back && !rim.includes(point) ? -z * 0.7 - 0.05 : z);
        color.push(...rgb);
      }
    }
  }
  return { position: new Float32Array(position), color: new Float32Array(color) };
}

export const crystal = {
  main: part(main, [P.apex, P.left, P.right, P.foot]),
  left: part(side(P, false), [P.sApex, P.sOut, P.sFoot, P.sIn]),
  right: part(side(M, true), [M.sApex, M.sOut, M.sFoot, M.sIn]),
  base: part(base, [P.sOut, P.tip, M.sOut]),
  edges: new Float32Array(edges.flat(2).map((v, i) => (i % 3 === 2 ? v + 0.004 : v))),
};
