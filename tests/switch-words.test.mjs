import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SwitchChainError, UserRejectedRequestError } from 'viem';
import { maybeUnknown, switchWords } from '../lib/wallet/switch-words.js';

const from = (code) => Object.assign(new Error('raw text of a wallet'), { code });

test('a refused switch is said in plain words, also when it is wrapped', () => {
  for (const error of [from(4001), from('ACTION_REJECTED'), new UserRejectedRequestError(from(4001)), new Error('x', { cause: from(4001) })]) {
    assert.match(switchWords(error), /^You said no in your wallet/);
    assert.equal(maybeUnknown(error), false);
  }
});

test('a chain the wallet does not know is added, not reported', () => {
  assert.equal(maybeUnknown(from(4902)), true);
  assert.equal(maybeUnknown(new SwitchChainError(from(-32603))), true);
  assert.equal(maybeUnknown({ code: 1, data: { originalError: { code: 4902 } } }), true);
  assert.equal(maybeUnknown(from(-32002)), false);
});

test('other failures say what to do and never show the wallet’s own text', () => {
  assert.match(switchWords(from(-32002)), /already has an open request/);
  for (const odd of [from(1), null, undefined, 'text']) assert.match(switchWords(odd), /choose Robinhood Chain/);
});
