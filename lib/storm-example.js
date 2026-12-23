// The one spend scene 6 follows. An example, but the numbers are run through the real rules:
// tests/journey-second.test.mjs checks that every line below is true of them.
import { stringToHex, zeroHash } from 'viem';
import { parseAmount } from './amount.js';
import { packFlake } from './replay.js';

const eth = parseAmount;
export const AMOUNT = eth('0.004');
export const PHASE = 1; // frost
export const AT = 1_798_074_900; // 8:15 pm in New York on 23 December 2026, after the bell

export const VAULT = {
  frozen: false,
  agentFrozen: false,
  recipientAllowed: true,
  balance: eth('0.25'),
  policy: {
    perSpend: eth('0.01'), perDay: eth('0.02'), lifetime: eth('0.2'), spentToday: 0n, spentTotal: 0n,
    expiry: AT + 30 * 86_400, day: 0, frostBps: 5000, deepBps: 0,
  },
};

const FLAKE = {
  agentId: 1n, version: 1, index: 0n, symbol: stringToHex('NVDA', { size: 32 }), weightBps: 2500,
  priceE8: 13_622_000_000n, reasonHash: zeroHash, at: AT - 60,
};
export const MEMO = packFlake(zeroHash, FLAKE);
export const shortHash = (hash) => `${hash.slice(0, 10)}…${hash.slice(-6)}`;

/** In the order the contract asks. */
export const CHECKS = [
  'The vault is not frozen',
  'The agent is not frozen',
  'A limit is set for ETH',
  'The permission has not expired',
  '0x51…c2 is on the list',
  'The amount is above zero',
  '0.004 fits one spend, 0.005',
  '0.004 fits today, 0.010',
  '0.004 fits the total, 0.200',
  'The vault holds enough',
];
