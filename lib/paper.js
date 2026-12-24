// The paper run: what the page, the API and the tests share.
export const MAX_AGENTS = 3;
export const CALLS_AN_HOUR = 60;
export const LEAST_ORDER = 1; // dollars
export const SIZES = [100, 1000]; // dollars each follower starts with
export const KEY = /^sleet_paper_[\w-]{43}$/;
export const PLACEHOLDER = 'YOUR_PAPER_KEY';

/** For bash. Every value in it is accepted as it stands, except the key. */
export const curlExample = (site) => `curl -X POST ${site}/api/paper/call \\
  -H "Authorization: Bearer ${PLACEHOLDER}" \\
  -H "Idempotency-Key: nvda-call-0001" \\
  -H "Content-Type: application/json" \\
  -d '{"symbol":"NVDA","weightBps":2500}'`;

const many = (n, word) => `${n} more ${word}${n === 1 ? '' : 's'}`;
/** Why there is no paper score yet, or null. */
export const needWords = (needs) =>
  needs && `No paper score yet: needs ${[needs.days && many(needs.days, 'day'), needs.flakes && many(needs.flakes, 'call')].filter(Boolean).join(' and ')}.`;
