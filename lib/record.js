// An agent's record in words, for the table on the landing page and on /agents.
export const HEAD = ['Name', 'Days on record', 'Net after costs', 'Worst fall', 'S&P 500, same days', 'Flakes'];

export const percent = (bps) => (bps === null || bps === undefined ? 'not yet' : `${bps < 0 ? '−' : ''}${(Math.abs(bps) / 100).toFixed(2)}%`);
export const cells = (a) => [a.name, a.days, percent(a.netBps), percent(a.worstBps), percent(a.indexBps), a.flakes];

const many = (n, word) => `${n} more ${word}${n === 1 ? '' : 's'}`;

/** Why there is no score yet, or what is odd about it. An empty list when there is nothing to say. */
export function notes({ needs, waiting, retired, score }) {
  const list = [];
  if (retired) list.push('Retired.');
  if (retired && score === null) list.push('It ended without a score.');
  else if (needs) {
    const parts = [needs.days && many(needs.days, 'day'), needs.flakes && many(needs.flakes, 'priced flake')].filter(Boolean);
    list.push(`No score yet: needs ${parts.join(' and ')}.`);
  } else if (score === null) list.push('The score is worked out at the next full hour.');
  if (waiting) list.push(`Waiting for a price: ${waiting} ${waiting === 1 ? 'flake is' : 'flakes are'} left out.`);
  return list;
}

/** A price in 1e-8 as text, without float rounding. */
export function priceText(e8) {
  const text = String(e8).padStart(9, '0');
  const part = text.slice(-8).replace(/0+$/, '').padEnd(2, '0');
  return `${text.slice(0, -8)}.${part}`;
}

/** How old our copy of the chain is. */
export function ageWords({ block, lagMinutes }) {
  if (block === null) return 'Nothing has been read from the chain yet.';
  if (lagMinutes === null) return `The chain is still being read. So far up to block ${block}.`;
  if (lagMinutes < 1) return `Read from the chain up to block ${block}, less than a minute ago.`;
  return `Read from the chain up to block ${block}, ${lagMinutes} ${lagMinutes === 1 ? 'minute' : 'minutes'} ago.`;
}
