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
