// Everything the vault app takes in as text: the link from the landing page, addresses, and the
// half-finished plan it keeps in this browser.
import { getAddress, isAddress, zeroAddress } from 'viem';
import { z } from 'zod';
import { parseAmount } from '../amount.js';
import { FIELDS } from '../assist-parse.js';

export const EMPTY = Object.fromEntries(FIELDS.map((field) => [field, '']));
export const MAX_BATCH = 50;

const amount = z.string().trim().max(40).regex(/^\d*\.?\d*$/);
const whole = z.string().trim().regex(/^\d{1,3}$/);
const SHAPE = { perSpend: amount, perDay: amount, lifetime: amount, frostPercent: whole, deepPercent: whole, days: whole };

/** Limits from the address bar. `draft` is null when none were sent; `dropped` names the unreadable ones. */
export function readDraft(params) {
  const draft = { ...EMPTY };
  const dropped = [];
  let given = 0;
  for (const field of FIELDS) {
    if (params[field] === undefined) continue;
    given += 1;
    const value = SHAPE[field].safeParse(params[field]);
    if (value.success) draft[field] = value.data;
    else dropped.push(field);
  }
  return { draft: given ? draft : null, dropped };
}

/** A checksummed address, or null. A mixed-case address with a wrong checksum is a typing error. */
export function readAddress(text) {
  const value = (text ?? '').trim();
  if (!isAddress(value, { strict: false })) return null;
  const hex = value.slice(2);
  const plain = hex === hex.toLowerCase() || hex === hex.toUpperCase();
  return plain || isAddress(value) ? getAddress(value.toLowerCase()) : null;
}

/** One problem for an address that must not be empty, zero or one of `not` ({ address: reason }). */
export function addressProblem(text, not = {}) {
  if (!(text ?? '').trim()) return 'Enter an address.';
  const address = readAddress(text);
  if (!address) return 'This is not a full address. Copy it again: 0x and 40 characters.';
  if (address === zeroAddress) return 'The zero address cannot be used.';
  return not[address] ?? null;
}

/** Many addresses, split by spaces, commas or lines. Doubles are dropped. */
export function readAddresses(text, not = {}) {
  const parts = (text ?? '').split(/[\s,;]+/).filter(Boolean);
  if (!parts.length) return { list: [], problem: 'Add at least one address.' };
  const list = [];
  for (const part of parts) {
    const problem = addressProblem(part, not);
    if (problem) return { list: [], problem: `${part.slice(0, 50)}: ${problem}` };
    const address = readAddress(part);
    if (!list.includes(address)) list.push(address);
  }
  if (list.length > MAX_BATCH) return { list: [], problem: `Add at most ${MAX_BATCH} addresses at a time.` };
  return { list, problem: null };
}

/** A draft that draftProblems found nothing wrong with, as the contract wants it. */
export const toLimits = (draft, decimals = 18) => ({
  perSpend: parseAmount(draft.perSpend, decimals),
  perDay: parseAmount(draft.perDay, decimals),
  lifetime: parseAmount(draft.lifetime, decimals),
  frostBps: Number(draft.frostPercent) * 100,
  deepBps: Number(draft.deepPercent) * 100,
});

export const policyArgs = (agent, asset, l, expiry) =>
  [agent, asset, l.perSpend, l.perDay, l.lifetime, expiry, l.frostBps, l.deepBps];

export const samePolicy = (policy, l, expiry) => Boolean(policy?.set)
  && ['perSpend', 'perDay', 'lifetime', 'frostBps', 'deepBps'].every((key) => policy[key] === l[key]) && policy.expiry === expiry;

// ---- the plan for adding an agent: two transactions that survive a reload

const address = z.string().refine((v) => isAddress(v));
const units = z.string().regex(/^\d{1,39}$/).transform(BigInt);
const bps = z.number().int().min(0).max(10_000);
const PLAN = z.strictObject({
  agent: address,
  asset: address,
  symbol: z.string().max(20),
  decimals: z.number().int().min(0).max(255),
  limits: z.strictObject({ perSpend: units, perDay: units, lifetime: units, frostBps: bps, deepBps: bps }),
  days: z.number().int().min(1).max(365),
  expiry: z.number().int().nullable(), // set when the first step is sent for signing
  recipients: z.array(address).min(1).max(MAX_BATCH),
  step: z.union([z.literal(1), z.literal(2)]), // the one still to be signed
  hash: z.string().regex(/^0x[0-9a-f]{64}$/i).nullable(), // that step's transaction, once sent
});

export const packPlan = (plan) => JSON.stringify(plan, (_, v) => (typeof v === 'bigint' ? String(v) : v));
export function unpackPlan(text) {
  try {
    const plan = PLAN.safeParse(JSON.parse(text));
    return plan.success ? plan.data : null;
  } catch {
    return null;
  }
}
