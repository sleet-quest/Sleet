// SleetVault._check, available() and the bookkeeping in spend(), copied from
// contracts/3_SleetVaultFactory.sol. All amounts are bigint in the smallest unit.
// If the contract and this file ever disagree, the contract is right.

const BPS = 10_000n;
const DAY = 86_400;

/** Same order as SleetVault.Verdict and VERDICTS in lib/contracts.js. */
export const VERDICT = {
  ok: 0, vaultFrozen: 1, agentFrozen: 2, noPolicy: 3, expired: 4, recipientNotAllowed: 5,
  zeroAmount: 6, overSpendLimit: 7, overDayLimit: 8, overLifetimeLimit: 9, lowBalance: 10,
};

const utcDay = (now) => Math.floor(now / DAY);
const min = (a, b) => (a < b ? a : b);
const left = (limit, used) => (limit > used ? limit - used : 0n);

function share(p, phase) {
  if (phase === 0) return BPS;
  if (phase === 1) return BigInt(p.frostBps);
  return BigInt(p.deepBps);
}

/** A limit after the clock has cut it. Rounds down, as the contract does. */
export const scaled = (limit, policy, phase) => (limit * share(policy, phase)) / BPS;

/** What counts against today's limit: nothing, once the UTC day has changed. */
export const spentToday = (policy, now) => (policy.day === utcDay(now) ? policy.spentToday : 0n);

/**
 * May this agent spend `amount` now? Returns an index into VERDICTS; 0 is yes.
 * @param vault  { frozen, agentFrozen, policy, recipientAllowed, balance }, where policy is null when
 *               none is set, or { perSpend, perDay, lifetime, spentToday, spentTotal, expiry, day, frostBps, deepBps }
 * @param phase  0 thaw, 1 frost, 2 deep freeze
 * @param now    unix seconds
 */
export function check({ frozen, agentFrozen, policy: p, recipientAllowed, balance }, amount, phase, now) {
  if (frozen) return VERDICT.vaultFrozen;
  if (agentFrozen) return VERDICT.agentFrozen;
  if (!p) return VERDICT.noPolicy;
  if (now >= p.expiry) return VERDICT.expired;
  if (!recipientAllowed) return VERDICT.recipientNotAllowed;
  if (amount === 0n) return VERDICT.zeroAmount;
  if (amount > scaled(p.perSpend, p, phase)) return VERDICT.overSpendLimit;
  if (spentToday(p, now) + amount > scaled(p.perDay, p, phase)) return VERDICT.overDayLimit;
  if (p.spentTotal + amount > p.lifetime) return VERDICT.overLifetimeLimit;
  if (amount > balance) return VERDICT.lowBalance;
  return VERDICT.ok;
}

/** The most this agent could spend in one transaction now. */
export function available({ frozen, agentFrozen, policy: p, balance }, phase, now) {
  if (frozen || agentFrozen || !p || now >= p.expiry) return 0n;
  let amount = min(scaled(p.perSpend, p, phase), left(scaled(p.perDay, p, phase), spentToday(p, now)));
  amount = min(amount, left(p.lifetime, p.spentTotal));
  return min(amount, balance);
}

/** The vault after a spend that `check` allowed. */
export function afterSpend(vault, amount, now) {
  const p = vault.policy;
  return {
    ...vault,
    balance: vault.balance - amount,
    policy: { ...p, day: utcDay(now), spentToday: spentToday(p, now) + amount, spentTotal: p.spentTotal + amount },
  };
}
