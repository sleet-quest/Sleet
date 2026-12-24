import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { curlExample, needWords } from '../lib/paper.js';
import { isListed, markCron, readOps, sendCode, tradeCode, Email } from '../lib/server/ops.js';
import { agentOf, AgentId, Call, CallKey, createAgent, createHours, listPaper, NewAgent, replaceKey, revokeKey, scorePaper, takeCall } from '../lib/server/paper.js';
import { HOUR, scoreVersion } from '../lib/server/scores.js';
import { logRuns } from '../lib/server/assist.js';

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const ANN = `0x${'a'.repeat(40)}`;
const BOB = `0x${'b'.repeat(40)}`;
const T0 = 1_798_549_200; // a full hour
const line = (hours, of) => Object.fromEntries(Array.from({ length: hours + 1 }, (_, i) => [T0 + i * HOUR, of(i)]));

async function database(t) {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(read('../db/01_schema.sql'));
  await db.exec(read('../db/02_app_role.sql'));
  await db.exec('SET ROLE sleet_app');
  return { db, sql: async (s, ...v) => (await db.sql(s, ...v)).rows };
}

test('keys and calls, as the limited database role', async (t) => {
  const { db, sql } = await database(t);
  const made = await Promise.all([1, 2, 3, 4, 5].map((n) => createAgent(sql, ANN, { name: `Agent ${n}`, model: 'm' })));
  const [first] = made.filter(Boolean);
  assert.equal(made.filter(Boolean).length, 3);
  assert.ok(await createAgent(sql, BOB, { name: 'His', model: 'm' }));
  assert.match(first.key, /^sleet_paper_[\w-]{43}$/);
  const { rows } = await db.query('SELECT * FROM sleet.paper_agents WHERE id = $1', [first.id]);
  assert.equal(rows[0].key_hash, createHash('sha256').update(first.key).digest('hex'));
  assert.ok(!JSON.stringify(rows).includes(first.key));

  assert.equal(await agentOf(sql, `Bearer ${first.key}`), first.id);
  for (const bad of [null, '', first.key, `Bearer ${first.key}x`, `Bearer ${first.key.slice(0, -1)}`, 'Bearer x', `Basic ${first.key}`]) assert.equal(await agentOf(sql, bad), null, String(bad));

  const now = () => (T0 + 60) * 1000;
  let price = '139.90';
  const getPrices = async () => ({ at: now() - 5000, prices: [{ symbol: 'NVDA', price }] });
  const call = (key, body, over) => takeCall(sql, first.id, key, body, { getPrices, now, ...over });
  const one = await call('call-0001', { symbol: 'NVDA', weightBps: 2500 });
  assert.equal(one.repeated, false);
  assert.deepEqual({ ...one.call, id: null }, { paper: true, id: null, symbol: 'NVDA', weightBps: 2500, priceE8: '13990000000', phase: 1, at: new Date(now()).toISOString() });
  price = '150.00';
  assert.deepEqual(await call('call-0001', { symbol: 'NVDA', weightBps: 9999 }), { call: one.call, repeated: true });
  assert.deepEqual(await call('call-0002', { symbol: 'TSLA', weightBps: 1 }), { error: 'no_price' });
  assert.deepEqual(await call('call-0002', { symbol: 'NVDA', weightBps: 1 }, { getPrices: async () => ({ at: now() - 61_000, prices: [{ symbol: 'NVDA', price }] }) }), { error: 'no_price' });
  assert.deepEqual(await call('call-0002', { symbol: 'NVDA', weightBps: 1 }, { getPrices: async () => ({ at: null, prices: [] }) }), { error: 'no_price' });
  const both = await Promise.all([1, 2].map(() => call('call-0003', { symbol: 'NVDA', weightBps: 3000 })));
  assert.deepEqual(both.map((b) => b.repeated).sort(), [false, true]);
  assert.deepEqual(both[0].call, both[1].call);

  let taken = 0;
  for (let i = 0; i < 70; i++) if (!(await call(`more-${1000 + i}`, { symbol: 'NVDA', weightBps: i })).error) taken += 1;
  assert.ok(taken <= 55 && taken >= 50, `${taken} taken`); // the calls above were counted too
  assert.equal((await call('call-0001', { symbol: 'NVDA', weightBps: 0 })).repeated, true); // a repeat is never refused

  assert.equal(await revokeKey(sql, BOB, first.id), false);
  assert.equal(await replaceKey(sql, BOB, first.id), null);
  assert.equal(await revokeKey(sql, ANN, first.id), true);
  assert.equal(await revokeKey(sql, ANN, first.id), false);
  assert.equal(await agentOf(sql, `Bearer ${first.key}`), null);
  const next = await replaceKey(sql, ANN, first.id);
  assert.equal(await agentOf(sql, `Bearer ${first.key}`), null);
  assert.equal(await agentOf(sql, `Bearer ${next.key}`), first.id);
  assert.equal(await createAgent(sql, ANN, { name: 'Fourth', model: 'm' }), null);

  let asked = 0;
  const hours = createHours({ hours: async () => { asked += 1; return line(3, () => 100); } });
  const list = await listPaper(sql, ANN, { hours, now: () => (T0 + 2 * HOUR + 5) * 1000 });
  assert.equal(list.length, 3);
  const mine = list.find((a) => a.id === first.id);
  assert.equal(mine.record.hours.length, 3);
  assert.equal(mine.calls.length, 20);
  assert.equal(asked, 2); // NVDA and the index, once each
  assert.equal(list.find((a) => a.id !== first.id).record, null);
  assert.ok(!JSON.stringify(list).includes('key'));
  t.mock.method(console, 'error', () => {});
  const down = createHours({ hours: async () => { throw new Error('down'); } });
  assert.equal((await listPaper(sql, ANN, { hours: down, now: () => (T0 + 2 * HOUR) * 1000 })).find((a) => a.id === first.id).record, 'no_price');
});

test('input is held to its shape', () => {
  assert.ok(Call.safeParse({ symbol: 'NVDA', weightBps: 0 }).success);
  for (const bad of [{ symbol: 'nvda', weightBps: 1 }, { symbol: 'NVDA', weightBps: 10_001 }, { symbol: 'NVDA', weightBps: 1.5 }, { symbol: 'NVDA', weightBps: '1' }, { symbol: 'NVDA', weightBps: 1, price: 5 }, { symbol: 'NVDA', weightBps: 1, at: 5 }, null]) {
    assert.equal(Call.safeParse(bad).success, false, JSON.stringify(bad));
  }
  for (const bad of ['short', 'x'.repeat(81), 'has a space', 'tab\there12', null]) assert.equal(CallKey.safeParse(bad).success, false);
  assert.deepEqual(NewAgent.parse({ name: ' Polar ', model: 'm' }), { name: 'Polar', model: 'm' });
  for (const bad of [{ name: '  ', model: 'm' }, { name: 'x'.repeat(49), model: 'm' }, { name: 'a\0b', model: 'm' }, { name: 'a', model: 'm', owner: ANN }]) assert.equal(NewAgent.safeParse(bad).success, false);
  assert.equal(AgentId.safeParse({ id: '1; DROP' }).success, false);
  assert.match(curlExample('https://s.example'), /Bearer YOUR_PAPER_KEY/);
  assert.ok(Call.safeParse(JSON.parse(curlExample('').match(/-d '(.+)'/)[1])).success);
});

test('small followers skip small orders and drift away', () => {
  const call = (hour, symbol, weightBps, price) => ({ at: T0 + hour * HOUR + 60, symbol, weightBps, priceE8: String(price * 1e8) });
  const prices = { NVDA: line(8, (i) => (i < 6 ? 100 : 200)), SP500: line(8, () => 5000) };
  // to 50%, then five steps of half a percent: $0.50 for the small one, $5 for the other
  const calls = [call(0, 'NVDA', 5000, 100), ...[1, 2, 3, 4, 5].map((i) => call(i, 'NVDA', 5000 + i * 50, 100))];
  const r = scorePaper({ calls, prices, to: T0 + 8 * HOUR });
  const [small, large] = r.followers;
  // after costs 1% of the small one is $0.9995, so it moves only at the third step and misses the last two
  assert.deepEqual([small.skipped, large.skipped], [4, 0]);
  assert.ok(large.netBps > small.netBps);
  assert.equal(r.hours.at(-1).length, 3);
  assert.notEqual(r.hours.at(-1)[1], r.hours.at(-1)[2]);
  assert.equal(needWords(r.needs), 'No paper score yet: needs 7 more days.');
  assert.equal(needWords(null), null);
  assert.equal(scorePaper({ calls: [call(1, 'NVDA', 1, 1)], prices, to: T0 + HOUR }), null);
  // big enough orders: a follower and the chain record are the same
  const flakes = [{ idx: 0, at: T0 + 60, symbol: 'NVDA', weightBps: 5000, seen: 100 }];
  assert.equal(scoreVersion({ flakes, prices, to: T0 + 8 * HOUR }).netBps, scoreVersion({ flakes, prices, to: T0 + 8 * HOUR, follower: { start: 100, least: 1 } }).netBps);
});

test('the operator numbers', async (t) => {
  const { sql } = await database(t);
  assert.deepEqual(await readOps(sql).then((o) => [o.cronAt, o.assist, o.rows.length]), [null, [], 14]);
  await markCron(sql);
  await markCron(sql);
  await logRuns(sql, [{ engine: 'model', ok: false, ms: 20 }, { engine: 'rules', ok: true, ms: 0 }]);
  await logRuns(sql, [{ engine: 'model', ok: true, ms: 40 }]);
  const o = await readOps(sql);
  assert.ok(Math.abs(o.cronAt - Date.now() / 1000) < 60);
  assert.deepEqual(o.assist, [{ engine: 'model', runs: 2, ok: 1, ms: 30 }, { engine: 'rules', runs: 1, ok: 1, ms: 0 }]);
  assert.equal(o.rows.find((r) => r.name === 'assist_log').rows, 3);
});

test('an emailed code becomes a short token, and the Neon session ends', async () => {
  const jwks = 'https://auth.example/db/auth/.well-known/jwks.json';
  const seen = [];
  const fetch = async (url, { method, headers, body }) => {
    seen.push([method, url.replace('https://auth.example/db/auth', ''), headers.Cookie, body]);
    if (url.endsWith('/sign-in/email-otp')) {
      return JSON.parse(body).otp === '123456'
        ? new Response('{}', { headers: [['Set-Cookie', 'a=1; Path=/; HttpOnly'], ['Set-Cookie', 'b=2; Secure']] })
        : new Response('{}', { status: 400 });
    }
    return new Response(url.endsWith('/token') ? '{"token":"aa.bb.cc"}' : '{}');
  };
  const base = { email: 'me@site.example', origin: 'https://s.example', jwks, fetch };
  assert.equal(await tradeCode({ ...base, otp: '000000' }), null);
  assert.equal(await tradeCode({ ...base, otp: '123456' }), 'aa.bb.cc');
  assert.deepEqual(seen.slice(2).map((s) => s.slice(0, 3)), [['GET', '/token', 'a=1; b=2'], ['POST', '/sign-out', 'a=1; b=2']]);
  await sendCode(base);
  assert.deepEqual(JSON.parse(seen.at(-1)[3]), { email: 'me@site.example', type: 'sign-in' });
  await assert.rejects(sendCode({ ...base, fetch: async () => new Response('', { status: 429 }) }), /429/);
  assert.equal(isListed(Email.parse(' Me@Site.example '), 'x@y.example, ME@site.example'), true);
  assert.equal(isListed('', ''), false);
  assert.equal(isListed('other@site.example', 'me@site.example'), false);
});
