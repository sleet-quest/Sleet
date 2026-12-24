import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { createSiweMessage } from 'viem/siwe';
import { verifyMessage } from 'viem';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { issueNonce, readSession, signIn, signOut, takeHit } from '../lib/server/auth.js';
import { phaseAt } from '../lib/market/clock.js';

const file = (n) => readFileSync(new URL(`../db/${n}`, import.meta.url), 'utf8');
const db = new PGlite();
const sql = async (s, ...v) => (await db.sql(s, ...v)).rows;
const me = privateKeyToAccount(generatePrivateKey());
const site = 'https://sleet.example';
const client = { verifySiweMessage: ({ message, signature }) => verifyMessage({ address: me.address, message, signature }) };
const siwe = (nonce, over = {}) =>
  createSiweMessage({ address: me.address, chainId: 4663, domain: 'sleet.example', uri: site, version: '1', nonce, issuedAt: new Date(), ...over });
const attempt = async (nonce, over, signer = me, cookieNonce = nonce) => {
  const message = siwe(nonce, over);
  return signIn(sql, client, { message, signature: await signer.signMessage({ message }), cookieNonce, siteUrl: site });
};
const denied = async (role, q) => {
  await db.exec(`SET ROLE ${role}`);
  try {
    await assert.rejects(db.exec(q), /permission denied|must be owner/, `${role}: ${q}`);
  } finally {
    await db.exec('RESET ROLE');
  }
};

before(async () => {
  // Reproduce Neon's Data API defaults, which open "public" to every signed-in user.
  await db.exec(`CREATE ROLE authenticated; CREATE ROLE anonymous;
    GRANT USAGE ON SCHEMA public TO authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO authenticated;`);
  await db.exec(file('01_schema.sql'));
  await db.exec(file('02_app_role.sql'));
  await db.exec(file('01_schema.sql')); // running twice must be harmless
  await db.exec(file('02_app_role.sql'));
});

test('every lock check passes', async () => {
  const { rows } = await db.query(file('03_check_locks.sql'));
  assert.ok(rows.length > 20);
  assert.deepEqual(rows.filter((r) => !r.ok), []);
});

test('Data API roles cannot reach private data', async () => {
  for (const role of ['authenticated', 'anonymous']) {
    await denied(role, 'SELECT * FROM sleet.sessions');
    await denied(role, "INSERT INTO sleet.nonces VALUES ('x', now())");
    await denied(role, 'DELETE FROM public.sleet_flakes');
    await db.exec(`SET ROLE ${role}; SELECT * FROM public.sleet_agents; RESET ROLE`);
  }
  await db.exec('CREATE TABLE public.later (id int)');
  await denied('authenticated', 'SELECT * FROM public.later');
});

test('the app role cannot rewrite history', async () => {
  await denied('sleet_app', 'DELETE FROM sleet.flakes');
  await denied('sleet_app', 'UPDATE sleet.vault_events SET block = 1');
  await denied('sleet_app', 'DROP TABLE sleet.agents');
});

test('sign in works once per nonce, as the app role', async () => {
  await db.exec('SET ROLE sleet_app');
  const nonce = await issueNonce(sql);
  const message = siwe(nonce);
  const input = { message, signature: await me.signMessage({ message }), cookieNonce: nonce, siteUrl: site };
  const [a, b] = await Promise.all([signIn(sql, client, input), signIn(sql, client, input)]);
  assert.equal([a, b].filter((r) => r.token).length, 1);
  const { token } = a.token ? a : b;
  assert.equal(await readSession(sql, token), me.address.toLowerCase());
  assert.equal(await readSession(sql, `${token.slice(0, -1)}!`), null);
  await signOut(sql, token);
  assert.equal(await readSession(sql, token), null);
  await db.exec('RESET ROLE');
});

test('bad sign-ins are refused', async () => {
  const fresh = () => issueNonce(sql);
  const other = privateKeyToAccount(generatePrivateKey());
  assert.equal((await attempt(await fresh(), { domain: 'evil.example' })).error, 'wrong_site');
  assert.equal((await attempt(await fresh(), { uri: 'https://evil.example' })).error, 'wrong_site');
  const odd = siwe(await fresh()).replace(`URI: ${site}`, 'URI: not a link');
  assert.equal((await signIn(sql, client, { message: odd, signature: await me.signMessage({ message: odd }), cookieNonce: 'x', siteUrl: site })).error, 'wrong_site');
  assert.equal((await attempt(await fresh(), { chainId: 1 })).error, 'wrong_chain');
  assert.equal((await attempt(await fresh(), { issuedAt: new Date(Date.now() - 6e5) })).error, 'stale');
  assert.equal((await attempt(await fresh(), {}, other)).error, 'bad_signature');
  assert.equal((await attempt(await fresh(), {}, me, 'someoneelsesnonce')).error, 'wrong_nonce');
  assert.equal((await attempt('neverissuedneverissued')).error, 'wrong_nonce');
  assert.equal((await signIn(sql, client, { message: 'hello', signature: '0x00', siteUrl: site })).error, 'bad_message');
});

test('rate limit closes after the limit', async () => {
  const seen = [];
  for (let i = 0; i < 4; i++) seen.push(await takeHit(sql, 'test:me', 3, 3600));
  assert.deepEqual(seen, [true, true, true, false]);
});

test('clock agrees with the contract rules', () => {
  const at = (s) => phaseAt(Date.parse(s) / 1000).name;
  assert.equal(at('2026-12-24T17:59:59Z'), 'thaw');
  assert.equal(at('2026-12-24T18:00:00Z'), 'deep'); // early close, then Christmas
  assert.equal(at('2026-12-28T21:00:00Z'), 'frost');
  assert.equal(at('2027-03-15T13:30:00Z'), 'thaw'); // daylight time
  assert.equal(at('2027-07-05T15:00:00Z'), 'deep');
  assert.equal(at('2028-02-01T15:00:00Z'), 'deep');
});
