// Small motion helpers shared by the scenes. Pure functions, no DOM.

export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
/** 0 to 1 with a soft start and end. */
export const smooth = (t) => {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
};

/**
 * One step of a critically damped spring, solved exactly, so it never overshoots at any frame rate.
 * `s` is { x, v }. `time` is roughly how long it trails its target, in seconds.
 */
export function follow(s, target, time, dt) {
  const w = 2 / time;
  const off = s.x - target;
  const step = (s.v + w * off) * dt;
  const e = Math.exp(-w * dt);
  s.v = (s.v - w * step) * e;
  s.x = target + (off + step) * e;
  return s.x;
}

const PULL = 9; // rad/s
const REBOUND = 0.14;

/**
 * A spring that pulls a piece onto a floor and lets it bounce once.
 * `s` is { x, v, bounced }, x being the height above the floor. Returns true on the first contact.
 */
export function drop(s, dt) {
  let hit = false;
  const n = Math.max(1, Math.ceil(dt / 0.004));
  for (let i = 0; i < n && (s.x > 0 || s.v !== 0); i++) {
    s.v -= PULL * PULL * s.x * (dt / n);
    s.x += s.v * (dt / n);
    if (s.x > 0) continue;
    s.x = 0;
    s.v = s.bounced ? 0 : -s.v * REBOUND;
    if (!s.bounced) hit = true;
    s.bounced = true;
  }
  return hit;
}
