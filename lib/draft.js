// The limit a visitor drafts on the landing page, checked the way SleetVault.setPolicy checks it.
import { parseAmount } from './amount.js';
import { FIELDS } from './assist-parse.js';

const UINT128 = 2n ** 128n - 1n;
export const FIELD_WORDS = {
  perSpend: 'limit per spend', perDay: 'daily limit', lifetime: 'total',
  frostPercent: 'share for the night', deepPercent: 'share for weekends', days: 'number of days',
};

/** Every reason this draft cannot be used yet, as [field, sentence]. */
export function draftProblems(draft) {
  const out = [];
  const say = (field, text) => out.push([field, text]);
  const amounts = {};
  for (const field of ['perSpend', 'perDay', 'lifetime']) {
    const text = (draft[field] ?? '').trim();
    if (!text) { say(field, `Set a ${FIELD_WORDS[field]}.`); continue; }
    const value = parseAmount(text);
    if (value === null) say(field, 'Write the amount like 0.01, with a point.');
    else if (value === 0n) say(field, 'Enter an amount above zero.');
    else if (value > UINT128) say(field, 'This amount is too large.');
    else amounts[field] = value;
  }
  if (amounts.perSpend > amounts.perDay) say('perSpend', 'One spend cannot be more than a day.');
  if (amounts.perDay > amounts.lifetime) say('perDay', 'A day cannot be more than the total.');

  const whole = (field, low, high) => {
    const text = (draft[field] ?? '').trim();
    if (!text) { say(field, `Set a ${FIELD_WORDS[field]}.`); return null; }
    if (/^\d{1,3}$/.test(text) && Number(text) >= low && Number(text) <= high) return Number(text);
    say(field, `Use a whole number from ${low} to ${high}.`);
    return null;
  };
  const night = whole('frostPercent', 0, 100);
  const weekend = whole('deepPercent', 0, 100);
  if (night !== null && weekend !== null && weekend > night) say('deepPercent', 'Weekends cannot keep more than nights.');
  whole('days', 1, 365);
  return out;
}

/** The link that carries a draft to the vault app. The app checks every value again. */
export const draftLink = (draft) =>
  `/app?${new URLSearchParams(FIELDS.map((field) => [field, draft[field].trim()]))}`;

/** ["a", "b", "c"] -> "a, b or c" */
export const listWords = (list, last = 'or') =>
  list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} ${last} ${list.at(-1)}`;
