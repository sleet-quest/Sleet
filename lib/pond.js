// Ice for the frozen clock: thin branches that grow inwards from the rim of a round pond, starting at one
// point and spreading both ways round, cut into the plates it breaks into. Rounded so server and browser agree.
import { seeded } from './opening/ice.js';

const rad = Math.PI / 180;
const EACH = 3; // branches on one plate
const SIDE = 60 * rad; // the angle ice branches at

/**
 * @param c centre of the pond, `r` its radius, `clear` the [x, y] radii of the oval kept free for the number
 * @param from angle of the starting point in degrees, clockwise from the top
 * Returns plates: [{ edge, bands: [path], away: [x, y], spin }]. Band 0 freezes first.
 */
export function freeze({ c, r, clear, from, bands = 16, plates = 8 }) {
  const random = seeded(930);
  const start = (from - 90) * rad;
  const turn = (Math.PI * 2) / plates;
  const at = (d, a) => `${Math.round(c + Math.cos(a) * d)} ${Math.round(c + Math.sin(a) * d)}`;
  const cuts = Array.from({ length: plates }, (_, i) => start + (i + 0.5) * turn);
  const kinks = cuts.map((a) => [r * (0.55 + random() * 0.2), a + (random() - 0.5) * 0.12]);

  return cuts.map((a, i) => {
    const b = a + turn;
    const mid = a + turn / 2;
    const next = kinks[(i + 1) % plates];
    const rim = [0, 1, 2, 3, 4].map((k) => at(r * 1.1, a + (turn * k) / 4));
    const plate = {
      edge: `M${c} ${c}L${at(...kinks[i])}L${rim.join('L')}L${at(...next)}Z`,
      bands: Array(bands).fill(''), away: [Math.cos(mid), Math.sin(mid)], spin: (random() - 0.5) * 9,
    };

    for (let k = 0; k < EACH; k++) {
      const angle = a + ((k + 0.5) / EACH) * (b - a);
      // how far round the rim this branch is from the start, 0 to 1
      const round = Math.abs(Math.atan2(Math.sin(angle - start), Math.cos(angle - start))) / Math.PI;
      const hole = 1 / Math.hypot(Math.cos(angle) / clear[0], Math.sin(angle) / clear[1]);
      const length = (r - hole) * (k === 1 ? 0.96 : 0.66);
      const line = (x, y, dir, size, inward) => {
        const x2 = x + Math.cos(dir) * size;
        const y2 = y + Math.sin(dir) * size;
        const dx = x2 - c;
        const dy = y2 - c;
        if (Math.hypot(dx / clear[0], dy / clear[1]) < 1 || Math.hypot(dx, dy) > r - 2) return;
        const band = Math.min(bands - 1, Math.floor((round * 0.72 + inward * 0.28) * bands));
        plate.bands[band] += `M${x.toFixed(1)} ${y.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}`;
      };
      const inwards = angle + Math.PI;
      const step = 13;
      const count = Math.floor(length / step);
      const width = r * (turn / EACH) * 0.62; // the longest side branch before two neighbours touch
      for (let n = 0; n < count; n++) {
        const d = r - 2 - n * step;
        const x = c + Math.cos(angle) * d;
        const y = c + Math.sin(angle) * d;
        const share = n / count;
        line(x, y, inwards, step, share);
        if (n === 0) continue;
        const long = width * (1 - share) * (n % 2 ? 1 : 0.55) * (0.88 + random() * 0.24);
        for (const s of [-1, 1]) {
          const dir = inwards + s * SIDE;
          line(x, y, dir, long, share);
          if (long < 20) continue;
          // needles on the long side branches, all in the same two directions
          for (const q of [0.4, 0.66]) {
            const nx = x + Math.cos(dir) * long * q;
            const ny = y + Math.sin(dir) * long * q;
            line(nx, ny, inwards, long * (1 - q) * 0.55, share);
          }
        }
      }
    }
    return plate;
  });
}
