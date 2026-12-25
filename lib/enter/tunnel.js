// A passage of ice, drawn with plain 2D canvas so it starts in the same frame as the tap and needs nothing from the GPU.
// The way into the app flies through it; inside the app the same walls stand still round the page.
import { clamp, lerp, smooth } from '../motion.js';
import { dice, ICE, mix } from '../stage/solid.js';

const SIDES = 9;
const DEEP = 13; // rings that are drawn
const NEAR = 0.07; // nothing closer to the eye than this
const NIGHT = '#0f1b22';
const METAL = ['#954611', '#b26321', '#77320d', '#c67f3a'];

const rings = new Map();
/** Ring `k`: its corners, the same on every visit. */
export function ring(k) {
  if (!rings.has(k)) {
    if (rings.size > 400) rings.clear();
    const roll = dice(k * 7919 + 11);
    rings.set(k, Array.from({ length: SIDES }, (_, i) => {
      const a = ((i + (roll() - 0.5) * 0.35) / SIDES) * Math.PI * 2 + k * 0.05;
      const r = 1.02 + roll() * 0.3;
      return [Math.cos(a) * r, Math.sin(a) * r * 0.92, k + (roll() - 0.5) * 0.28];
    }));
  }
  return rings.get(k);
}
const shades = new Map();
/** The colour of a facet: ice or a copper band, lit from above, darker the deeper it is. In steps, so few colours are made. */
function shade(k, i, side, light, depth, dim) {
  const far = Math.round(clamp(depth / DEEP) * 24);
  const key = `${k % 60}:${i}:${side}:${far}:${dim}`;
  if (!shades.has(key)) {
    if (shades.size > 6000) shades.clear();
    const metal = k % 5 === 0;
    const base = metal ? METAL[(i + side) % 4] : ICE[(k * 3 + i * 2 + side) % ICE.length];
    shades.set(key, mix(base, NIGHT, clamp(lerp(metal ? 0.1 : 0.3, 0.97, (far / 24) ** 0.75) + (1 - light) * 0.26 + dim, 0, 0.985)));
  }
  return shades.get(key);
}

/**
 * Draws the passage seen from `z`, looking along it. `end` is the last ring: what lies beyond it stays transparent.
 * `dim` 0 to 1 makes the walls darker. `cx`, `cy` is the middle in px, `roll` turns the eye.
 */
export function drawTunnel(g, { w, h, z, end = Infinity, cx = w / 2, cy = h / 2, roll = 0, dim = 0, lines = true }) {
  const f = Math.hypot(w, h) * 0.42;
  const [c, s] = [Math.cos(roll), Math.sin(roll)];
  const see = ([x, y, at]) => {
    const d = Math.max(NEAR, at - z);
    return [cx + ((x * c - y * s) / d) * f, cy + ((x * s + y * c) / d) * f];
  };
  const first = Math.floor(z);
  const last = Math.min(first + DEEP, end);
  for (let k = last - 1; k >= first; k--) {
    const [near, far] = [ring(k).map(see), ring(k + 1).map(see)];
    const depth = Math.max(0, k - z);
    for (let i = 0; i < SIDES; i++) {
      const j = (i + 1) % SIDES;
      const up = Math.sin(((i + 0.5) / SIDES) * Math.PI * 2 + k * 0.05); // canvas y runs down, so the floor has +1
      const light = clamp(0.5 + up * 0.5);
      const tri = (side, a, b, d) => {
        const colour = shade(k, i, side, light, depth, dim);
        g.fillStyle = colour;
        g.strokeStyle = colour; // closes the hairlines between two facets
        g.beginPath();
        g.moveTo(a[0], a[1]);
        g.lineTo(b[0], b[1]);
        g.lineTo(d[0], d[1]);
        g.closePath();
        g.fill();
        g.stroke();
      };
      if ((i + k) % 2) { tri(0, near[i], near[j], far[j]); tri(1, near[i], far[j], far[i]); } else { tri(0, near[i], near[j], far[i]); tri(1, near[j], far[j], far[i]); }
    }
    if (lines && k % 5 === 0) {
      g.strokeStyle = `rgb(236 196 143 / ${(clamp(1 - depth / DEEP) * (1 - dim) * 0.9).toFixed(2)})`;
      g.beginPath();
      near.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
      g.stroke();
    }
  }
  return Number.isFinite(end) ? ring(end).map(see) : null;
}

const OPEN = 0.3; // seconds the tapped button takes to open into the passage
export const LEAST = 0.62; // seconds of flight before it may end, also when the page is ready at once
const OUT = 0.62; // seconds from there to the end of the passage
const AHEAD = 9; // rings between the eye and the way out when the page is ready

/** One flight: `frame(t, ready)` draws the picture at `t` seconds and returns true when it is over. `from` is the tapped point. */
export function createFlight(g, { w, h, from }) {
  const roll = dice(4663);
  const flakes = Array.from({ length: w < 700 ? 50 : 110 }, () => ({ a: roll() * Math.PI * 2, r: 0.18 + roll() * 0.7, z: roll() * DEEP }));
  let z = 0;
  let last = 0;
  let leave = null; // { t, z, end }
  return {
    frame(t, ready) {
      const dt = Math.min(0.05, Math.max(0, t - last));
      last = t;
      if (ready && !leave && t >= LEAST) leave = { t, z, end: Math.floor(z) + AHEAD };
      const out = leave ? clamp((t - leave.t) / OUT) : 0;
      if (leave) z = lerp(leave.z, leave.end + 0.6, out * out * (1.6 - 0.6 * out));
      else z += dt * lerp(2.5, 11, smooth(t / 0.7));

      const open = smooth(t / OPEN);
      const [cx, cy] = [lerp(from.x, w / 2, smooth(t / 0.5)), lerp(from.y, h / 2, smooth(t / 0.5))];
      g.clearRect(0, 0, w, h);
      g.save();
      if (open < 1) {
        const r = Math.hypot(w, h) * 1.05 * open ** 1.6;
        g.beginPath();
        for (let i = 0; i < SIDES; i++) {
          const a = (i / SIDES) * Math.PI * 2 + open;
          g.lineTo(from.x + Math.cos(a) * r, from.y + Math.sin(a) * r);
        }
        g.closePath();
        g.clip();
      }
      g.lineWidth = 1;
      const dark = leave ? 1 - smooth(out / 0.45) : 1; // what is beyond the way out: night, then the page
      if (dark > 0) {
        g.globalAlpha = dark;
        g.fillStyle = NIGHT;
        g.fillRect(0, 0, w, h);
        g.globalAlpha = 1;
      }
      const hole = drawTunnel(g, { w, h, z, end: leave ? leave.end : Infinity, cx, cy, roll: Math.sin(t * 1.3) * 0.22 });
      if (hole) {
        g.strokeStyle = '#ecc48f';
        g.lineWidth = 1 + out * 5;
        g.beginPath();
        hole.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.closePath();
        g.stroke();
      }
      // snow that streaks past
      const f = Math.hypot(w, h) * 0.42;
      g.strokeStyle = '#f7f9fa';
      g.lineCap = 'round';
      const speed = leave ? 0.3 : 0.05 + 0.16 * smooth(t / 0.7);
      for (const p of flakes) {
        const d = (((p.z - z) % DEEP) + DEEP) % DEEP + 0.12;
        const [x, y] = [Math.cos(p.a) * p.r, Math.sin(p.a) * p.r];
        g.globalAlpha = clamp(1.1 - d / DEEP) * 0.85 * (1 - out);
        g.lineWidth = Math.min(4, 1.6 / d + 0.5);
        g.beginPath();
        g.moveTo(cx + (x / d) * f, cy + (y / d) * f);
        g.lineTo(cx + (x / (d + speed)) * f, cy + (y / (d + speed)) * f);
        g.stroke();
      }
      g.restore();
      g.globalAlpha = 1;
      return out >= 1;
    },
  };
}
