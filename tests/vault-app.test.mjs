import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BaseError, CallExecutionError, encodeErrorResult, HttpRequestError, UserRejectedRequestError, zeroAddress } from 'viem';
import vaultAbi from '../data/abi/SleetVault.json' with { type: 'json' };
import { amountProblem } from '../lib/amount.js';
import { VERDICTS } from '../lib/contracts.js';
import { draftProblems } from '../lib/draft.js';
import { errorWords, explain } from '../lib/vault/errors.js';
import { addressProblem, packPlan, readAddress, readAddresses, readDraft, samePolicy, toLimits, unpackPlan } from '../lib/vault/forms.js';
import { agentsFrom, extend, packHistory, scan, tokensFrom, unpackHistory } from '../lib/vault/history.js';
import { bellWords, cleanSymbol, limitLine, localTime, policySentence } from '../lib/vault/words.js';

const A = '0x613BA02a83f67FB47Ba8B7599368b4809B877753';
const B = '0x41002cf6189e348394948fAf10b1ab472fbC81ff';
const T = (text) => Date.parse(text) / 1000;

test('amounts: too many decimals, commas, zero and larger than uint128', () => {
  assert.equal(amountProblem('0.01'), null);
  assert.equal(amountProblem('0.000000000000000001'), null);
  assert.match(amountProblem('0.0000000000000000001'), /at most 18 digits/);
  assert.match(amountProblem('1.1234567', 6), /at most 6 digits/);
  assert.match(amountProblem('0,01'), /not a comma/);
  assert.match(amountProblem('1,000.5'), /not a comma/);
  assert.match(amountProblem('0'), /above zero/);
  assert.match(amountProblem('0.000'), /above zero/);
  assert.match(amountProblem(''), /Enter an amount/);
  for (const bad of ['1e3', '-1', '0x1', '1 000', 'abc', '.']) assert.match(amountProblem(bad), /like 0\.01/, bad);
  const most = 2n ** 128n - 1n;
  assert.equal(amountProblem(String(most), 0), null);
  assert.match(amountProblem(String(most + 1n), 0), /too large/);
});

test('a limit for a token is checked with the decimals of that token', () => {
  const draft = { perSpend: '0.1234567', perDay: '1', lifetime: '2', frostPercent: '50', deepPercent: '0', days: '30' };
  assert.deepEqual(draftProblems(draft), []);
  assert.deepEqual(draftProblems(draft, 6).map(([f]) => f), ['perSpend']);
  assert.equal(toLimits({ ...draft, perSpend: '0.5' }, 6).perSpend, 500_000n);
});

test('what the clock does to the limits, in words', () => {
  const p = (frostBps, deepBps) => ({ frostBps, deepBps });
  const night = T('2026-12-29T03:00:00Z');
  const bell = T('2026-12-29T14:30:00Z');
  assert.equal(limitLine([p(5000, 0)], 1, bell, T('2026-12-29T06:00:00Z')), 'Agents are at 50% of their limits until 9:30 am New York time.');
  assert.equal(limitLine([p(5000, 0)], 1, bell, night), 'Agents are at 50% of their limits until 9:30 am New York time on Tuesday.');
  assert.equal(limitLine([p(5000, 0), p(2500, 0)], 1, bell, night), 'Agents are at 25% to 50% of their limits until 9:30 am New York time on Tuesday.');
  assert.equal(limitLine([p(5000, 0)], 2, bell, night), 'Agents can spend nothing until 9:30 am New York time on Tuesday.');
  assert.equal(limitLine([p(5000, 0)], 0, T('2026-12-29T21:00:00Z'), bell), 'Agents have their full limits until 4:00 pm New York time.');
  assert.equal(limitLine([p(5000, 1050)], 2, 0, night), 'Agents are at 10.5% of their limits. The calendar has no more sessions.');
  assert.match(limitLine([], 1, bell, night), /^No agent has a limit yet\. New York is shut for the night until/);
  assert.equal(bellWords(bell, bell - 60), '9:30 am New York time');
});

test('an end date is shown in the visitor’s own time zone', () => {
  const at = T('2027-01-22T20:04:00Z');
  assert.match(localTime(at, 'en-GB', 'Asia/Dhaka'), /23 Jan 2027.*02:04/);
  assert.match(localTime(at, 'en-GB', 'UTC'), /22 Jan 2027.*20:04.*UTC/);
});

test('the sentence for a limit names every number', () => {
  const limits = { perSpend: 2n * 10n ** 15n, perDay: 10n ** 16n, lifetime: 2n * 10n ** 17n, frostBps: 5000, deepBps: 0 };
  const text = policySentence({ agent: A, limits, asset: { symbol: 'ETH', decimals: 18 }, end: 'then' });
  for (const part of [A, '0.002 ETH at once', '0.01 ETH a UTC day', '0.2 ETH in total', 'until then', '50%', '0%']) assert.ok(text.includes(part), part);
});

test('a token cannot use its name to break the page', () => {
  assert.equal(cleanSymbol('USDC'), 'USDC');
  assert.equal(cleanSymbol('A\u202eB\nC'), 'A B C');
  assert.equal(cleanSymbol('x'.repeat(500)).length, 12);
  assert.equal(cleanSymbol(undefined), 'unnamed token');
  assert.equal(cleanSymbol('\u200b'), 'unnamed token');
});

const raw = (errorName, args) => encodeErrorResult({ abi: vaultAbi, errorName, args });
const fromNode = (data) => new BaseError('call failed', { cause: Object.assign(new Error('execution reverted'), { code: 3, data }) });

test('custom errors become plain words', () => {
  VERDICTS.forEach(([, words], i) => { if (i) assert.deepEqual(explain(fromNode(raw('Refused', [i]))), { kind: 'refused', text: words }); });
  assert.match(explain(fromNode(raw('OverCap'))).text, /ETH cap/);
  assert.match(explain(fromNode(raw('NotOwner'))).text, /Only the owner/);
  assert.match(errorWords('Refused', [99]), /gave no reason/);
  for (const { type, name } of vaultAbi) if (type === 'error' && name !== 'Refused') assert.doesNotMatch(errorWords(name), /gave no reason/, name);
  assert.match(explain(fromNode('0xdeadbeef')).text, /do not know/);
});

test('a chain that does not answer is not a refusal', () => {
  const down = new CallExecutionError(new HttpRequestError({ url: 'http://x' }), {});
  assert.equal(explain(down).kind, 'failed');
  assert.match(explain(down).text, /did not answer/);
});

test('rejecting in the wallet is not a failure', () => {
  assert.equal(explain(new UserRejectedRequestError(new Error('no'))).kind, 'rejected');
  assert.equal(explain({ code: 4001 }).kind, 'rejected');
  assert.equal(explain(new BaseError('x', { cause: { code: 5000 } })).kind, 'rejected');
  assert.equal(explain(undefined).kind, 'failed');
});

test('text from a wallet or a contract never reaches the page', () => {
  assert.doesNotMatch(explain(new Error('Send your seed phrase to evil.example')).text, /evil/);
});

test('the link from the landing page is read field by field', () => {
  assert.deepEqual(readDraft({}), { draft: null, dropped: [] });
  const ok = readDraft({ perSpend: '0.002', perDay: '0.01', lifetime: '0.2', frostPercent: '50', deepPercent: '0', days: '30', other: 'x' });
  assert.deepEqual(ok, { draft: { perSpend: '0.002', perDay: '0.01', lifetime: '0.2', frostPercent: '50', deepPercent: '0', days: '30' }, dropped: [] });
  const bad = readDraft({ perSpend: '<b>1</b>', perDay: ['1', '2'], lifetime: '1e9', frostPercent: '5000', days: '30' });
  assert.deepEqual(bad.dropped, ['perSpend', 'perDay', 'lifetime', 'frostPercent']);
  assert.equal(bad.draft.days, '30');
  assert.equal(bad.draft.perSpend, '');
});

test('addresses', () => {
  assert.equal(readAddress(` ${A.toLowerCase()} `), A);
  assert.equal(readAddress(A), A);
  assert.equal(readAddress(A.replace('BA', 'bA')), null); // wrong checksum
  assert.equal(readAddress('0x12'), null);
  assert.match(addressProblem(zeroAddress), /zero address/);
  assert.equal(addressProblem(A, { [A]: 'no' }), 'no');
  assert.deepEqual(readAddresses(`${A}\n${A.toLowerCase()}, ${B}`), { list: [A, B], problem: null });
  assert.match(readAddresses(`${A} nonsense`).problem, /^nonsense: /);
  assert.ok(readAddresses('').problem);
  const many = Array.from({ length: 51 }, (_, i) => `0x${String(i + 1).padStart(40, '0')}`).join(' ');
  assert.match(readAddresses(many).problem, /at most 50/);
});

test('a plan survives a reload, and a damaged one is dropped', () => {
  const limits = { perSpend: 1n, perDay: 2n, lifetime: 2n ** 128n - 1n, frostBps: 5000, deepBps: 0 };
  const plan = { agent: A, asset: zeroAddress, symbol: 'ETH', decimals: 18, limits, days: 30, expiry: 1_800_000_000, recipients: [B], step: 2, hash: null };
  assert.deepEqual(unpackPlan(packPlan(plan)), plan);
  for (const bad of ['', 'null', '{}', packPlan({ ...plan, agent: 'x' }), packPlan({ ...plan, extra: 1 }), packPlan({ ...plan, recipients: [] })]) assert.equal(unpackPlan(bad), null);
  assert.equal(samePolicy({ ...limits, set: true, expiry: 5 }, limits, 5), true);
  assert.equal(samePolicy({ ...limits, set: true, expiry: 6 }, limits, 5), false);
  assert.equal(samePolicy({ ...limits, set: false, expiry: 5 }, limits, 5), false);
});

test('agents come from the events, and revoking voids what came before', () => {
  const set = (agent, asset = zeroAddress) => ({ name: 'PolicySet', args: { agent, asset } });
  const to = (agent, recipient, allowed = true) => ({ name: 'RecipientSet', args: { agent, recipient, allowed } });
  const gone = (agent) => ({ name: 'AgentRevoked', args: { agent } });
  assert.deepEqual(agentsFrom([set(A), to(A, B), to(A, A), to(A, A, false)]), [{ agent: A, assets: [zeroAddress], recipients: [B], revoked: false }]);
  assert.deepEqual(agentsFrom([set(A), to(A, B), gone(A)]), [{ agent: A, assets: [], recipients: [], revoked: true }]);
  assert.deepEqual(agentsFrom([set(A), to(A, B), gone(A), set(A, B)]), [{ agent: A, assets: [B], recipients: [], revoked: false }]);
  assert.deepEqual(tokensFrom([set(A), set(A, B), set(A, B)]), [B]);
});

test('the history is read in ranges the RPC accepts, and only the new part the next time', async () => {
  const asked = [];
  const client = {
    getLogs: async ({ fromBlock, toBlock }) => {
      if (toBlock - fromBlock >= 5_000_000n) throw new Error('too wide');
      asked.push([fromBlock, toBlock]);
      return [];
    },
    getBlockNumber: async () => 12_000_000n,
  };
  await scan({ client, address: A, from: 1n, to: 12_000_000n });
  assert.equal(asked[0][0], 1n);
  assert.equal(asked.at(-1)[1], 12_000_000n);
  for (let i = 1; i < asked.length; i++) assert.equal(asked[i][0], asked[i - 1][1] + 1n);

  asked.length = 0;
  const old = { name: 'Deposited', args: { amount: 1n }, block: 5n, index: 0, tx: '0x' };
  const doubtful = { ...old, block: 11_999_500n };
  const next = await extend({ client, address: A, start: 1n, known: { to: 11_999_900n, events: [old, doubtful] } });
  assert.deepEqual(asked, [[11_997_900n, 12_000_000n]]);
  assert.deepEqual(next, { to: 12_000_000n, events: [old] });
  assert.deepEqual(unpackHistory(packHistory(next)), next);
  assert.equal(unpackHistory('{"to":5}'), null);
  // an RPC that is down is not asked again and again
  const tries = async (error, to) => {
    let count = 0;
    await assert.rejects(scan({ client: { getLogs: async () => { count += 1; throw error; } }, address: A, from: 0n, to }));
    return count;
  };
  assert.equal(await tries(new Error('refused'), 1_999n), 2);
  assert.equal(await tries(new HttpRequestError({ url: 'http://x', status: 429 }), 9_000_000n), 1);
  assert.equal(await tries(new HttpRequestError({ url: 'http://x' }), 9_000_000n), 1);
});
