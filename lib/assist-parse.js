// Reads a spending limit out of a plain sentence with rules, not AI. A later engine may use a
// model; this one must be good enough alone. It never guesses: what it cannot place, it lists.

export const MAX_TEXT = 400;
export const FIELDS = ['perSpend', 'perDay', 'lifetime', 'frostPercent', 'deepPercent', 'days'];

const NUMBER = String.raw`(?<![\w.,])(?:\d[\d,]*(?:\.\d+)?|\.\d+)`;
const SHARE_WORDS = {
  nothing: 0, none: 0, zero: 0, 'no spending': 0, "don't spend": 0, 'do not spend': 0, stop: 0,
  'a quarter': 25, quarter: 25, 'one quarter': 25, 'a half': 50, half: 50, 'three quarters': 75,
  everything: 100, full: 100, 'the full limit': 100, 'the whole limit': 100,
};
const words = (list) => [...list].sort((a, b) => b.length - a.length).join('|');

// What a value can belong to. Order does not matter; the nearest one wins.
const CONTEXTS = [
  ['perSpend', String.raw`(?:per|each|every|a|any one|in one|at) (?:single )?(?:spend|time|payment|purchase|transaction|tx|trade|go)\b|at once\b`],
  ['perDay', String.raw`(?:a|per|each|every|in a|in one) day\b|daily\b|/ ?day\b`],
  ['lifetime', String.raw`(?:in |the |a )?total\b|overall\b|altogether\b|lifetime\b|all together\b`],
  ['frostPercent', String.raw`overnight\b|(?:at|by|every|each|during the) nights?\b|nights?\b|after the (?:bell|close)\b`],
  ['deepPercent', String.raw`(?:at|on|over|during|every) (?:the )?(?:weekends?|holidays?)\b|weekends?\b|holidays?\b`],
];
const TERM = { day: 1, week: 7, month: 30, year: 365 };

function find(text, source, make) {
  return [...text.matchAll(new RegExp(source, 'gi'))].map((m) => ({ start: m.index, end: m.index + m[0].length, ...make(m) }));
}

/** "1,000.5" -> "1000.5". Null for "0,01" and anything else that could be read two ways. */
function plain(number) {
  if (number.includes(',') && !/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(number)) return null;
  const [whole, part] = number.replaceAll(',', '').split('.');
  return `${whole.replace(/^0+(?=\d)/, '') || '0'}${part ? `.${part}` : ''}`;
}

/**
 * Returns { values, parts, missing, unread }.
 *   values   { [field]: string } for the fields it understood
 *   parts    [{ field, start, end }] where in the text each one was read, in text order
 *   missing  fields it found nothing for
 *   unread   pieces of the text that look like a limit and could not be placed
 */
export function parseLimit(input) {
  const text = input.slice(0, MAX_TEXT).replaceAll('’', "'");
  const values = {};
  const parts = [];
  const unread = [];
  const taken = [];
  const free = (t) => !taken.some((o) => t.start < o.end && o.start < t.end);
  const claim = (list) => list.filter((t) => free(t) && taken.push(t));
  const skip = (t) => unread.push({ start: t.start, text: text.slice(t.start, t.end) });

  // 1. how long: "for 30 days", "2 weeks", "for a month"
  const terms = claim(find(text, String.raw`(?:for )?(${NUMBER}) ?(day|week|month|year)s?\b|for (?:a|one) (week|month|year)\b`, (m) => {
    const n = m[1] ? plain(m[1]) : '1';
    return { n: n && /^\d{1,4}$/.test(n) ? Number(n) * TERM[(m[2] ?? m[3]).toLowerCase()] : null };
  }));
  for (const t of terms) {
    if (values.days || !t.n || t.n > 365) skip(t);
    else {
      values.days = String(t.n);
      parts.push({ field: 'days', start: t.start, end: t.end });
    }
  }

  // 2. shares, then amounts
  const cut = claim(find(text, String.raw`(?:cut|reduced?|lower(?:ed)?|drop(?:ped)?|down)(?: it)? by (${NUMBER}) ?(?:%|percent\b)|(${NUMBER}) ?(?:%|percent) (?:less|lower|off)\b`, (m) => ({ n: plain(m[1] ?? m[2]), less: true })));
  const percent = claim(find(text, String.raw`(${NUMBER}) ?(?:%|percent\b)`, (m) => ({ n: plain(m[1]) })));
  const spoken = claim(find(text, String.raw`\b(${words(Object.keys(SHARE_WORDS))})\b`, (m) => ({ n: String(SHARE_WORDS[m[1].toLowerCase()]), spoken: true })));
  const shares = [...cut, ...percent, ...spoken].map((t) => {
    const n = t.n !== null && /^\d{1,3}$/.test(t.n) && Number(t.n) <= 100 ? Number(t.n) : null;
    return { ...t, value: n === null ? null : String(t.less ? 100 - n : n), kind: 'share' };
  });
  // money in anything but ETH is not something this reads
  claim(find(text, String.raw`[$€£₹] ?\d[\d,.]*\d|[$€£₹] ?\d|-\d[\d,.]*(?: ?(?:eth|ether)\b)?|${NUMBER} ?(?!(?:eth|ether|a|per|each|every|in|at|and|or|for|total|daily|overall|altogether|on|overnight)\b)[a-z]{2,}\b`, () => ({}))).forEach(skip);
  const amounts = claim(find(text, String.raw`(${NUMBER})(?: ?(?:eth|ether)\b)?`, (m) => ({ value: plain(m[1]), kind: 'amount' })));

  // 3. pair every value with the nearest word that says what it is for
  const contexts = CONTEXTS.flatMap(([field, source]) =>
    find(text, String.raw`(?<!\w)(?:${source})`, () => ({ field, kind: field.endsWith('Percent') ? 'share' : 'amount' })).filter(free));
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
