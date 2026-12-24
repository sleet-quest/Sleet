// What the footer says about the market, next to the city and in the status line.
import { countdown, marketWords, newYork, timeWords } from './market/words.js';

const bell = (t) => timeWords(newYork(t).minutes).replace(/ [ap]m$/, '');

/** One line of text for the lights in the windows. */
export function lightWords(now) {
  const m = marketWords(now);
  if (m.phase === 0) return 'New York is open. The lights are on.';
  if (!m.known) return 'The market calendar does not reach today. The lights are out.';
  const day = m.phase === 2 ? `${newYork(m.nextBell).weekday} ` : ''; // overnight it is always the next opening
  return `New York is shut until ${day}${bell(m.nextBell)}. The lights are out.`;
}

/** { market, next } for the status line. */
export function statusWords(now) {
  const m = marketWords(now);
  if (!m.known) return { market: 'not on the calendar', next: 'not known' };
  const at = newYork(m.nextBell);
  const name = m.phase === 0 ? 'closing' : 'opening';
  return { market: m.phase === 0 ? 'open' : 'shut', next: `${name}, ${at.weekday} ${timeWords(at.minutes)} New York time, in ${countdown(m.nextBell - now)}` };
}

/** How old our copy of the chain is, from /api/status. Null when the answer does not say. */
export function lagWords(status) {
  const lag = status?.lagMinutes;
  if (!Number.isInteger(lag) || lag < 0) return null;
  if (lag < 1) return 'less than a minute behind the chain';
  if (lag < 120) return `${lag} ${lag === 1 ? 'minute' : 'minutes'} behind the chain`;
  return `${Math.floor(lag / 60)} hours behind the chain`;
}
