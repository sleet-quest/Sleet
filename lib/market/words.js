// The market clock in plain words, always New York time.
import calendar from '../../data/sessions.json' with { type: 'json' };
import { phaseAt } from './clock.js';

const DAY = 86400;
const FULL_SESSION = 6.5 * 3600;

const format = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York', hourCycle: 'h23',
  weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

export function newYork(t) {
  const p = Object.fromEntries(format.formatToParts(t * 1000).map(({ type, value }) => [type, value]));
  return {
    weekday: p.weekday,
    date: `${p.weekday} ${p.day} ${p.month} ${p.year}`,
    minutes: Number(p.hour) * 60 + Number(p.minute),
  };
}

/** 1215 -> "8:15 pm" */
export function timeWords(minutes) {
  const h = Math.floor(minutes / 60) % 24;
  return `${h % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

export const WEATHER_WORDS = { thaw: 'thaw', frost: 'frost', deep: 'deep freeze' };

/** What the calendar says about a moment. Outside the calendar it says so instead of guessing. */
export function marketWords(t, sessions = calendar) {
  const now = phaseAt(t, sessions);
  const known = now.phase !== 2 || (now.lastClose > 0 && now.nextBell > 0);
  let market = 'not on the calendar';
  if (now.phase === 0) market = 'open';
  else if (now.phase === 1) market = 'shut for the night';
  else if (known) market = `shut until ${newYork(now.nextBell).weekday}`;
  return { ...now, known, market, weather: WEATHER_WORDS[now.name] };
}

/** 17648 -> "04:54:08" */
export function countdown(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, '0')).join(':');
}

/**
 * The most recent full session that is followed by a normal night, as { open, close, end }, where
 * `end` is the next opening bell, 24 hours later. Before the calendar's first one, that first one.
 */
export function normalDay(now, sessions = calendar) {
  let found = null;
  for (const open of sessions.opens) {
    if (open > now && found) break;
    const close = phaseAt(open, sessions).nextBell;
    const night = phaseAt(close, sessions);
    if (close - open !== FULL_SESSION || night.phase !== 1 || night.nextBell - open !== DAY) continue;
    found = { open, close, end: night.nextBell };
  }
  return found;
}

/** The first Saturday after `open` that is shut from 9:30 to 9:30, by the same calendar. */
export function weekendAfter(open, sessions = calendar) {
  const bell = newYork(open).minutes;
  for (let t = open + DAY; t < open + 30 * DAY; t += DAY) {
    const start = newYork(t);
    if (start.weekday !== 'Saturday' || start.minutes !== bell || newYork(t + DAY).minutes !== bell) continue;
    if (phaseAt(t, sessions).phase === 2 && phaseAt(t + DAY, sessions).phase === 2) return t;
  }
  return null;
}
