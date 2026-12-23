// The same rules as SleetClock.sol, for the browser and the server.
import calendar from '../../data/sessions.json' with { type: 'json' };

export const PHASES = ['thaw', 'frost', 'deep'];
const DAY = 86400;

/** @param t unix seconds. @returns {{ phase: 0|1|2, name: string, lastClose: number, nextBell: number }} */
export function phaseAt(t, { opens, closes } = calendar) {
  let lo = 0;
  let hi = opens.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (closes[mid] > t) hi = mid;
    else lo = mid + 1;
  }
  const lastClose = lo === 0 ? 0 : closes[lo - 1];
  const out = (phase, nextBell) => ({ phase, name: PHASES[phase], lastClose, nextBell });
  if (lo === opens.length) return out(2, 0);
  if (t >= opens[lo]) return out(0, closes[lo]);
  if (lastClose && opens[lo] - lastClose <= DAY) return out(1, opens[lo]);
  return out(2, opens[lo]);
}
