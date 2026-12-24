// The example values in the features section, run through the same rules as the contract.
import { stringToHex, zeroHash } from 'viem';
import { parseAmount } from './amount.js';
import { parseLimit } from './assist-parse.js';
import { packFlake } from './replay.js';
import { check, VERDICT } from './vault-rules.js';

const eth = parseAmount;
export const AT = 1_798_050_000; // any fixed moment works
export const SPEND = eth('0.004');
export const EXAMPLE = {
  frozen: false,
  agentFrozen: false,
  recipientAllowed: true,
  balance: eth('0.25'),
  policy: {
    perSpend: eth('0.01'), perDay: eth('0.02'), lifetime: eth('0.04'), spentToday: 0n, spentTotal: 0n,
    expiry: AT + 30 * 86_400, day: 0, frostBps: 5000, deepBps: 0,
  },
};

const LIST = ['0x51…c2', '0x9e…41'];
/** Two addresses that ask to be paid, and what the vault answers. */
export const PAYEES = ['0x51…c2', '0xd4…0b'].map((to) => {
  const verdict = check({ ...EXAMPLE, recipientAllowed: LIST.includes(to) }, SPEND, 0, AT);
  return { to, verdict, paid: verdict === VERDICT.ok };
});
export { LIST };

const SENTENCE = 'Spend 0.01 ETH a day, half overnight, for 30 days';
const FIELDS = { perDay: ['Most per day', 'ETH'], frostPercent: ['Kept overnight', '%'], days: ['Lasts', 'days'] };
const { parts, values } = parseLimit(SENTENCE);
/** The sentence in pieces, the understood ones marked, and the fields they fill. */
export const PLAIN = {
  pieces: parts.flatMap(({ start, end }, i) => [
    { text: SENTENCE.slice(i ? parts[i - 1].end : 0, start) },
    { text: SENTENCE.slice(start, end), mark: true },
  ]).concat({ text: SENTENCE.slice(parts.at(-1).end) }),
  fields: Object.entries(FIELDS).map(([field, [label, unit]]) => ({ label, unit, value: values[field] })),
};

const CALLS = [['NVDA', 2500], ['AAPL', 1000], ['NVDA', 0], ['TSLA', 1500]];
/** Four calls of one agent. Each hash is made from the one before it and everything in the call. */
export const RECORDS = CALLS.reduce((list, [symbol, weightBps], i) => {
  const before = list.at(-1)?.hash ?? zeroHash;
  const hash = packFlake(before, {
    agentId: 1n, version: 1, index: BigInt(i), symbol: stringToHex(symbol, { size: 32 }), weightBps,
    priceE8: 10_000_000_000n, reasonHash: zeroHash, at: AT + i * 3600,
  });
  return [...list, { symbol, share: `${weightBps / 100}%`, before, hash }];
}, []);
