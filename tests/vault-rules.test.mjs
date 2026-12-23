import { test } from 'node:test';
import assert from 'node:assert/strict';
import { afterSpend, available, check, scaled, spentToday, VERDICT } from '../lib/vault-rules.js';
import { VERDICTS } from '../lib/contracts.js';

const NOW = 1_798_050_000;
const DAY = 86_400;
const today = Math.floor(NOW / DAY);
const policy = (over) => ({
  perSpend: 100n, perDay: 300n, lifetime: 1000n, spentToday: 0n, spentTotal: 0n,
  expiry: NOW + 30 * DAY, day: today, frostBps: 5000, deepBps: 1000, ...over,
});
const vault = (over, limits) => ({
  frozen: false, agentFrozen: false, recipientAllowed: true, balance: 5000n, policy: policy(limits), ...over,
});
const says = (v, amount, phase = 0, now = NOW) => VERDICTS[check(v, amount, phase, now)][0];

test('the verdict numbers match the list the site shows', () => {
  assert.deepEqual(Object.values(VERDICT), VERDICTS.map((_, i) => i));
  const snake = Object.keys(VERDICT).map((k) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`));
  assert.deepEqual(snake, VERDICTS.map(([name]) => name));
});

test('every verdict', () => {
  assert.equal(says(vault(), 100n), 'ok');
  assert.equal(says(vault({ frozen: true }), 1n), 'vault_frozen');
  assert.equal(says(vault({ agentFrozen: true }), 1n), 'agent_frozen');
  assert.equal(says(vault({ policy: null }), 1n), 'no_policy');
  assert.equal(says(vault({}, { expiry: NOW }), 1n), 'expired');
  assert.equal(says(vault({}, { expiry: NOW + 1 }), 1n), 'ok');
  assert.equal(says(vault({ recipientAllowed: false }), 1n), 'recipient_not_allowed');
  assert.equal(says(vault(), 0n), 'zero_amount');
  assert.equal(says(vault(), 101n), 'over_spend_limit');
  assert.equal(says(vault({}, { spentToday: 201n }), 100n), 'over_day_limit');
  assert.equal(says(vault({}, { spentToday: 200n }), 100n), 'ok');
  assert.equal(says(vault({}, { spentTotal: 901n }), 100n), 'over_lifetime_limit');
  assert.equal(says(vault({}, { spentTotal: 900n }), 100n), 'ok');
  assert.equal(says(vault({ balance: 99n }), 100n), 'low_balance');
});

test('when several rules refuse, the first in contract order answers', () => {
  const v = vault({ frozen: true, agentFrozen: true, recipientAllowed: false, balance: 0n },
    { expiry: NOW, spentToday: 300n, spentTotal: 1000n });
  const order = [says(v, 0n)];
  v.frozen = false; order.push(says(v, 0n));
  v.agentFrozen = false; order.push(says({ ...v, policy: null }, 0n), says(v, 0n));
  v.policy.expiry = NOW + 1; order.push(says(v, 0n));
  v.recipientAllowed = true; order.push(says(v, 0n), says(v, 101n), says(v, 100n));
  v.policy.spentToday = 0n; order.push(says(v, 100n));
  v.policy.spentTotal = 0n; order.push(says(v, 100n));
  v.balance = 100n; order.push(says(v, 100n));
  assert.deepEqual(order, [...VERDICTS.slice(1).map(([name]) => name), 'ok']);
});

test('frost and deep freeze keep their share of both limits, never of the total', () => {
  assert.equal(says(vault(), 50n, 1), 'ok');
  assert.equal(says(vault(), 51n, 1), 'over_spend_limit');
  assert.equal(says(vault({}, { spentToday: 101n }), 50n, 1), 'over_day_limit');
  assert.equal(says(vault(), 10n, 2), 'ok');
  assert.equal(says(vault(), 11n, 2), 'over_spend_limit');
  assert.equal(says(vault({}, { deepBps: 0 }), 1n, 2), 'over_spend_limit');
  assert.equal(says(vault({}, { spentTotal: 950n }), 50n, 1), 'ok');
  assert.deepEqual([0, 1, 2].map((ph) => available(vault(), ph, NOW)), [100n, 50n, 10n]);
});

test('today ends at midnight UTC', () => {
  const v = vault({}, { spentToday: 300n, spentTotal: 300n });
  const midnight = (today + 1) * DAY;
  assert.equal(says(v, 1n, 0, midnight - 1), 'over_day_limit');
  assert.equal(says(v, 100n, 0, midnight), 'ok');
  assert.equal(available(v, 0, midnight - 1), 0n);
  assert.equal(available(v, 0, midnight), 100n);
  const next = afterSpend(v, 100n, midnight);
  assert.deepEqual([next.policy.day, next.policy.spentToday, next.policy.spentTotal], [today + 1, 100n, 400n]);
  // the day only has to differ, as in the contract
  assert.equal(spentToday(policy({ day: 0, spentToday: 9n }), NOW), 0n);
});

test('shares round down', () => {
  const p = policy({ perSpend: 3n, perDay: 3n, frostBps: 5000, deepBps: 3333 });
  assert.equal(scaled(3n, p, 1), 1n);
  assert.equal(scaled(3n, p, 2), 0n);
  assert.equal(says(vault({ policy: p }), 1n, 1), 'ok');
  assert.equal(says(vault({ policy: p }), 2n, 1), 'over_spend_limit');
});

test('available is the smallest of the four limits, and 0 when nothing may be spent', () => {
  assert.equal(available(vault({}, { spentToday: 280n }), 0, NOW), 20n);
  assert.equal(available(vault({}, { spentTotal: 993n }), 0, NOW), 7n);
  assert.equal(available(vault({ balance: 4n }), 0, NOW), 4n);
  assert.equal(available(vault({}, { spentToday: 200n }), 1, NOW), 0n); // over tonight's limit already
  for (const v of [vault({ frozen: true }), vault({ agentFrozen: true }), vault({ policy: null }), vault({}, { expiry: NOW })]) {
    assert.equal(available(v, 0, NOW), 0n);
  }
});

test('what available says can be spent, and one more cannot', () => {
  for (let i = 0; i < 400; i++) {
    const r = (n) => BigInt((i * 7919 + n * 104729) % 997);
    const v = vault({ balance: r(1) }, { perSpend: r(2) + 1n, perDay: r(2) + r(3) + 1n, spentToday: r(4), spentTotal: r(5) });
    const phase = i % 3;
    const most = available(v, phase, NOW);
    if (most > 0n) assert.equal(says(v, most, phase), 'ok');
    assert.notEqual(says(v, most + 1n, phase), 'ok');
  }
});
