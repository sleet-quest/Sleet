// Ice for the frozen clock: ferns that spread over a round pond from one point on its rim,
// cut into the plates it breaks into. Rounded to whole units so server and browser agree.
import { seeded } from './opening/ice.js';

const rad = Math.PI / 180;

/**
 * @param c centre of the pond, `r` its radius, `clear` the [x, y] radii of the oval kept free for the number
 * @param from angle of the starting point in degrees, clockwise from the top
 * Returns plates: [{ edge, bands: [path], away: [x, y], spin }]. Band 0 is nearest the start.
 */
export function freeze({ c, r, clear, from, bands = 16, plates = 8 }) {
  const random = seeded(930);
  const ox = c + Math.sin(from * rad) * r;
  const oy = c - Math.cos(from * rad) * r;
  const inward = Math.atan2(c - oy, c - ox);

  const cuts = Array.from({ length: plates }, (_, i) => ((i + (random() - 0.5) * 0.5) / plates) * Math.PI * 2);
  const list = cuts.map((a, i) => {
    const b = i + 1 < plates ? cuts[i + 1] : cuts[0] + Math.PI * 2;
    const mid = (a + b) / 2;
    return { a, b, away: [Math.cos(mid), Math.sin(mid)], spin: (random() - 0.5) * 9, bands: Array(bands).fill('') };
  });
  const kinks = cuts.map((a) => [r * (0.55 + random() * 0.2), a + (random() - 0.5) * 0.24]);
  const at = (d, a) => `${Math.round(c + Math.cos(a) * d)} ${Math.round(c + Math.sin(a) * d)}`;
  list.forEach((p, i) => {
    const j = (i + 1) % plates;
    const rim = [0, 1, 2, 3, 4].map((k) => at(r * 1.1, p.a + ((p.b - p.a) * k) / 4));
    p.edge = `M${c} ${c}L${at(...kinks[i])}L${rim.join('L')}L${at(...kinks[j])}Z`;
  });

  const segment = (x, y, x2, y2) => {
    const mx = (x + x2) / 2 - c;
    const my = (y + y2) / 2 - c;
    if (Math.hypot(mx, my) > r - 2 || Math.hypot(mx / clear[0], my / clear[1]) < 1) return;
    let a = Math.atan2(my, mx);
    while (a < cuts[0]) a += Math.PI * 2;
    const plate = list.find((p) => a >= p.a && a < p.b) ?? list[0];
    const band = Math.min(bands - 1, Math.floor((Math.hypot(mx + c - ox, my + c - oy) / (2 * r)) * bands));
    plate.bands[band] += `M${Math.round(x)} ${Math.round(y)}L${Math.round(x2)} ${Math.round(y2)}`;
  };
  const grow = (x, y, angle, length, level) => {
    const step = [24, 15, 10][level];
    let side = random() < 0.5 ? 1 : -1;
    for (let gone = 0; gone < length; gone += step) {
      angle += (random() - 0.5) * 0.1;
      const x2 = x + Math.cos(angle) * step;
      const y2 = y + Math.sin(angle) * step;
      segment(x, y, x2, y2);
      x = x2;
      y = y2;
      if (level < 2) {
        // short near the start, where the stems are crowded, and long where they have spread out
        const reach = level ? (length - gone) * 0.5 : Math.min(gone * 0.34, 92);
        const long = reach * (0.7 + random() * 0.5);
        if (long > 12) grow(x, y, angle + side * 60 * rad, long, level + 1);
        side = -side;
      }
    }
  };
  for (let i = 0; i < 9; i++) {
    const lean = ((i - 4) / 4) * 72 * rad;
    grow(ox, oy, inward + lean, 2 * r * Math.cos(lean) + 20, 0);
  }
  return list.map(({ edge, bands: b, away, spin }) => ({ edge, bands: b, away, spin }));
}
