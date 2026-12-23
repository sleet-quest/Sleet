// The sentences of the vault app: what the clock does to the limits, and what a wallet is asked to sign.
import { formatUnits } from 'viem';
import { showAmount } from '../amount.js';
import { newYork, timeWords } from '../market/words.js';

export const short = (address) => `${address.slice(0, 6)}…${address.slice(-4)}`;
export const percent = (bps) => `${bps / 100}%`;

/** Text from a token contract: no line breaks, no invisible or direction-changing marks, short. */
export const cleanSymbol = (text) =>
  (typeof text === 'string' ? text.replace(/[\p{C}\p{Z}]+/gu, ' ').trim().slice(0, 12) : '') || 'unnamed token';

export const money = (value, { symbol, decimals }, places = 0) => `${places ? showAmount(value, places, decimals) : formatUnits(value, decimals)} ${symbol}`;

const shareOf = (policy, phase) => [10_000, policy.frostBps, policy.deepBps][phase];

/** "9:30 am New York time", with the weekday when the bell is on another day. */
export function bellWords(bell, now) {
  const at = newYork(bell);
  const time = `${timeWords(at.minutes)} New York time`;
  return at.date === newYork(now).date ? time : `${time} on ${at.weekday}`;
}

/** What the clock does to the agents now. `bell` is 0 when the calendar has no next session. */
export function limitLine(policies, phase, bell, now) {
  const until = bell ? ` until ${bellWords(bell, now)}` : '. The calendar has no more sessions';
  if (!policies.length) return `No agent has a limit yet. New York is ${['open', 'shut for the night', 'shut'][phase]}${until}.`;
  if (phase === 0) return `Agents have their full limits${until}.`;
  const shares = policies.map((p) => shareOf(p, phase));
  const [low, high] = [Math.min(...shares), Math.max(...shares)];
  if (high === 0) return `Agents can spend nothing${until}.`;
  return `Agents are at ${low === high ? percent(low) : `${percent(low)} to ${percent(high)}`} of their limits${until}.`;
}

/** A moment in the visitor's own time zone, with the zone named. */
export const localTime = (seconds, locale, timeZone) =>
  new Intl.DateTimeFormat(locale, {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short', timeZone,
  }).format(Number(seconds) * 1000);

/** What setPolicy does. `limits` holds bigints and basis points. */
export const policySentence = ({ agent, limits, asset, end }) =>
  `Let ${agent} spend up to ${money(limits.perSpend, asset)} at once, ${money(limits.perDay, asset)} a UTC day and ${money(limits.lifetime, asset)} in total, until ${end}. `
  + `Overnight it keeps ${percent(limits.frostBps)} of the first two, and ${percent(limits.deepBps)} at weekends and on holidays.`;

export const recipientsSentence = (agent, list, allowed) =>
  `${allowed ? 'Let' : 'Stop'} ${agent} ${allowed ? 'pay' : 'paying'} ${list.length === 1 ? 'this address' : `these ${list.length} addresses`}: ${list.join(', ')}.`;
