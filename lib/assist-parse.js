// Reads a spending limit out of a plain sentence with rules, not AI. A later engine may use a
// model; this one must be good enough alone. It never guesses: what it cannot place, it lists.
// It reads English and Hinglish ("roz 0.01 ETH, raat ko aadha").

export const MAX_TEXT = 400;
export const FIELDS = ['perSpend', 'perDay', 'lifetime', 'frostPercent', 'deepPercent', 'days'];

const NUMBER = String.raw`(?<![\w.,])(?:\d[\d,]*(?:\.\d+)?|\.\d+)`;
const SHARE_WORDS = {
  nothing: 0, none: 0, zero: 0, 'no spending': 0, "don't spend": 0, 'do not spend': 0, stop: 0,
  'a quarter': 25, quarter: 25, 'one quarter': 25, 'a half': 50, half: 50, 'three quarters': 75,
  everything: 100, full: 100, 'the full limit': 100, 'the whole limit': 100,
  'kuch nahi': 0, 'kuch nahin': 0, 'kuch bhi nahi': 0, 'kuch bhi nahin': 0, 'bilkul nahi': 0, band: 0,
  chauthai: 25, 'ek chauthai': 25, aadha: 50, aadhi: 50, adha: 50, adhi: 50, 'teen chauthai': 75, pura: 100, poora: 100, puri: 100, poori: 100,
};
const words = (list) => [...list].sort((a, b) => b.length - a.length).join('|');

// What a value can belong to. Order does not matter; the nearest one wins.
const CONTEXTS = [
  ['perSpend', String.raw`(?:per|each|every|a|any one|in one|at) (?:single )?(?:spend|time|payment|purchase|transaction|tx|trade|go)\b|at once\b|(?:ek|har|per) (?:baar|bar|payment|transaction|kharch)(?: ?(?:me|mein|main))?\b`],
  ['perDay', String.raw`(?:a|per|each|every|in a|in one) day\b|daily\b|/ ?day\b|roz(?:ana)?\b|(?:har|per|prati) ?(?:roz|din)\b|(?:ek )?din (?:me|mein|main|bhar|ka|ki)\b`],
  ['lifetime', String.raw`(?:in |the |a )?total\b|overall\b|altogether\b|lifetime\b|all together\b|kul(?: mila ?(?:ke|kar))?\b|sab mila ?(?:ke|kar)\b`],
  ['frostPercent', String.raw`overnight\b|(?:at|by|every|each|during the) nights?\b|nights?\b|after the (?:bell|close)\b|(?:har )?raat(?: ?(?:ko|me|mein|main|bhar))?\b`],
  ['deepPercent', String.raw`(?:at|on|over|during|every) (?:the )?(?:weekends?|holidays?)\b|weekends?\b|holidays?\b|chh?utt?i(?:yon)?(?: ?(?:ke din|pe|par|ko|me|mein))?\b`],
];
const TERM = { day: 1, din: 1, week: 7, haft: 7, month: 30, mahin: 30, maheen: 30, year: 365, saal: 365 };
const COUNT = { ek: 1, two: 2, do: 2, three: 3, teen: 3, four: 4, char: 4, five: 5, paanch: 5, six: 6, ten: 10, das: 10, fifteen: 15, pandrah: 15, twenty: 20, bees: 20, thirty: 30, tees: 30, sixty: 60, ninety: 90 };
const IN = String.raw`(?! ?(?:me|mein|main|ka|ki)\b)`; // "ek hafte mein" is a rate, not how long

function find(text, source, make) {
  return [...text.matchAll(new RegExp(source, 'gi'))].map((m) => ({ start: m.index, end: m.index + m[0].length, ...make(m) }));
}

/** "1,000.5" -> "1000.5". Null for "0,01" and anything else that could be read two ways. */
function plain(number) {
  if (number.includes(',') && !/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(number)) return null;
  const [whole, part] = number.replaceAll(',', '').split('.');
  return `${whole.replace(/^0+(?=\d)/, '') || '0'}${part ? `.${part}` : ''}`;
}

/** Every number and share word in the text, sorted by what it can be. */
function scan(input) {
  // "1 din mein" is one day as a rate. The 1 is blanked, so that every position stays the same.
  const text = input.slice(0, MAX_TEXT).replaceAll('’', "'").replace(/(?<![\d.,])1(?= (?:din|baar|bar) ?(?:me|mein|main)\b)/gi, ' ');
  const taken = [];
  const free = (t) => !taken.some((o) => t.start < o.end && o.start < t.end);
  const claim = (list) => list.filter((t) => free(t) && taken.push(t));

  // 1. how long: "for 30 days", "2 weeks", "for a month", "ek mahina"
  const unit = String.raw`(day|din|week|haft|month|mahin|maheen|year|saal)`;
  const terms = claim(find(text, String.raw`(?:for )?(?:(${NUMBER})|(?<!\w|har |every )(${words(Object.keys(COUNT))})) ?${unit}(?:s|e|a|on|o)?\b${IN}|for (?:a|one) (week|month|year)\b`, (m) => {
    const n = m[1] ? plain(m[1]) : m[2] ? String(COUNT[m[2].toLowerCase()]) : '1';
    return { n: n && /^\d{1,4}$/.test(n) ? Number(n) * TERM[(m[3] ?? m[4]).toLowerCase()] : null };
  }));

  // 2. shares, then amounts
  const cut = claim(find(text, String.raw`(?:cut|reduced?|lower(?:ed)?|drop(?:ped)?|down)(?: it)? by (${NUMBER}) ?(?:%|percent\b)|(${NUMBER}) ?(?:%|percent) (?:less|lower|off)\b`, (m) => ({ n: plain(m[1] ?? m[2]), less: true })));
  const percent = claim(find(text, String.raw`(${NUMBER}) ?(?:%|percent\b)`, (m) => ({ n: plain(m[1]) })));
  const spoken = claim(find(text, String.raw`\b(${words(Object.keys(SHARE_WORDS))})\b`, (m) => ({ n: String(SHARE_WORDS[m[1].toLowerCase()]), spoken: true })));
  const shares = [...cut, ...percent, ...spoken].map((t) => {
    const n = t.n !== null && /^\d{1,3}$/.test(t.n) && Number(t.n) <= 100 ? Number(t.n) : null;
    return { ...t, value: n === null ? null : String(t.less ? 100 - n : n), kind: 'share' };
  });
  // money in anything but ETH is not something this reads
  const foreign = claim(find(text, String.raw`[$€£₹] ?\d[\d,.]*\d|[$€£₹] ?\d|-\d[\d,.]*(?: ?(?:eth|ether)\b)?|${NUMBER} ?(?!(?:eth|ether|a|per|each|every|in|at|and|or|for|total|daily|overall|altogether|on|overnight|roz|rozana|har|ek|raat|kul|tak|se|ka|ki|ke|me|mein|main|pe|par|max|maximum|weekends?|nights?|holidays?|sab)\b)[a-z]{2,}\b`, () => ({})));
  const amounts = claim(find(text, String.raw`(${NUMBER})(?: ?(?:eth|ether)\b)?`, (m) => ({ value: plain(m[1]), kind: 'amount' })));
  return { text, terms, shares, amounts, foreign, free };
}

/**
 * Returns { values, parts, missing, unread }.
 *   values   { [field]: string } for the fields it understood
 *   parts    [{ field, start, end }] where in the text each one was read, in text order
 *   missing  fields it found nothing for
 *   unread   pieces of the text that look like a limit and could not be placed
 */
export function parseLimit(input) {
  const values = {};
  const parts = [];
  const unread = [];
  const { text, terms, shares, amounts, foreign, free } = scan(input);
  const skip = (t) => unread.push({ start: t.start, text: text.slice(t.start, t.end) });

  for (const t of terms) {
    if (values.days || !t.n || t.n > 365) skip(t);
    else {
      values.days = String(t.n);
      parts.push({ field: 'days', start: t.start, end: t.end });
    }
  }
  foreign.forEach(skip);

  // pair every value with the nearest word that says what it is for
  const contexts = CONTEXTS.flatMap(([field, source]) =>
    find(text, String.raw`(?:(?<!\w)|(?=/))(?:${source})`, () => ({ field, kind: field.endsWith('Percent') ? 'share' : 'amount' })).filter(free));
  const all = [...shares, ...amounts];
  const gapOf = (v, c) => (c.start >= v.end ? { from: v.end, to: c.start } : { from: c.end, to: v.start });
  const pairs = [];
  for (const v of all) {
    for (const c of contexts) {
      if (v.kind !== c.kind) continue;
      const { from, to } = gapOf(v, c);
      const between = text.slice(from, to);
      const crossed = [...all, ...contexts].filter((o) => o !== v && o !== c && o.start >= from && o.end <= to).length;
      const breaks = (between.match(/[,;]|\.(?!\d)/g) ?? []).length;
      pairs.push({ v, c, cost: to - from + crossed * 40 + breaks * 30 + (c.start < v.start ? 1 : 0) });
    }
  }
  pairs.sort((a, b) => a.cost - b.cost);
  const placed = new Set();
  for (const { v, c, cost } of pairs) {
    if (cost > 60 || placed.has(v) || placed.has(c) || v.value === null || values[c.field]) continue;
    placed.add(v).add(c);
    values[c.field] = v.value;
    const { from, to } = gapOf(v, c);
    if (to - from <= 1) parts.push({ field: c.field, start: Math.min(v.start, c.start), end: Math.max(v.end, c.end) });
    else parts.push({ field: c.field, start: v.start, end: v.end });
  }
  // "nothing overnight or at weekends": the second word shares the value of the first
  for (const c of contexts) {
    if (c.kind !== 'share' || values[c.field]) continue;
    const other = contexts.find((o) => placed.has(o) && o.kind === 'share' && /^ ?,? ?(?:and|or|&) ?$/i.test(text.slice(Math.min(o.end, c.end), Math.max(o.start, c.start))));
    if (!other) continue;
    values[c.field] = values[other.field];
    parts.push({ field: c.field, start: c.start, end: c.end });
  }
  for (const v of all) if (!placed.has(v) && !v.spoken) skip(v);

  return {
    values,
    parts: parts.sort((a, b) => a.start - b.start),
    missing: FIELDS.filter((f) => values[f] === undefined),
    unread: unread.sort((a, b) => a.start - b.start).map((u) => u.text.trim()),
  };
}

/**
 * What the text could justify, for checking somebody else's reading of it. A bare number can be an amount
 * or a share; "30 days" is only ever days, "50%" only a share, and "50 USDC" is nothing.
 */
export function numbersIn(input) {
  const { text, terms, shares, amounts } = scan(input);
  const bare = amounts.filter((t) => t.value !== null && !/eth/i.test(text.slice(t.start, t.end)));
  return {
    amounts: new Set(amounts.map((t) => t.value).filter((v) => v !== null)),
    shares: new Set([...shares, ...bare].map((t) => t.value).filter((v) => v !== null)),
    days: new Set(terms.map((t) => t.n).filter(Boolean).map(String)),
  };
}
