// Sign-in with a wallet (EIP-4361). Plain functions that take `sql`, so the tests can run
// them against a real Postgres. Sessions are random tokens stored as hashes and can be revoked.
import { createHash, randomBytes } from 'node:crypto';
import { parseSiweMessage } from 'viem/siwe';

export const NONCE_COOKIE = 'sleet_nonce';
// The __Host- prefix makes browsers refuse the cookie without Secure, Path=/ and an exact host.
export const SESSION_COOKIE = process.env.NODE_ENV === 'production' ? '__Host-sleet' : 'sleet_dev';
export const NONCE_SECONDS = 300;
export const SESSION_SECONDS = 60 * 60 * 24 * 7;
export const CHAIN_ID = 4663;

const sha256 = (v) => createHash('sha256').update(v).digest('hex');
const later = (seconds) => new Date(Date.now() + seconds * 1000).toISOString();

export async function issueNonce(sql) {
  const nonce = randomBytes(16).toString('hex');
  await sql`DELETE FROM sleet.nonces WHERE expires_at < now()`;
  await sql`INSERT INTO sleet.nonces (nonce, expires_at) VALUES (${nonce}, ${later(NONCE_SECONDS)})`;
  return nonce;
}

/**
 * @param client a viem public client for Robinhood Chain; verifySiweMessage also accepts
 *               smart-account signatures
 * @returns {{ token: string, address: string } | { error: string }}
 */
export async function signIn(sql, client, { message, signature, cookieNonce, siteUrl }) {
  if (typeof message !== 'string' || message.length > 2000) return { error: 'bad_message' };
  if (typeof signature !== 'string' || !/^0x[0-9a-fA-F]{2,20000}$/.test(signature)) return { error: 'bad_signature' };

  const m = parseSiweMessage(message);
  const site = new URL(siteUrl);
  if (!m.address || !m.nonce || !m.issuedAt) return { error: 'bad_message' };
  if (m.domain !== site.host || !URL.canParse(m.uri ?? '') || new URL(m.uri).origin !== site.origin) return { error: 'wrong_site' };
  if (m.chainId !== CHAIN_ID) return { error: 'wrong_chain' };
  if (!cookieNonce || m.nonce !== cookieNonce) return { error: 'wrong_nonce' };
  if (Math.abs(Date.now() - m.issuedAt.getTime()) > NONCE_SECONDS * 1000) return { error: 'stale' };

  // Burn the nonce first. Two requests racing with one signature cannot both win.
  const burned = await sql`DELETE FROM sleet.nonces WHERE nonce = ${m.nonce} AND expires_at > now() RETURNING nonce`;
  if (burned.length !== 1) return { error: 'wrong_nonce' };

  const valid = await client
    .verifySiweMessage({ message, signature, domain: site.host, nonce: m.nonce })
    .catch(() => false);
  if (!valid) return { error: 'bad_signature' };

  const token = randomBytes(32).toString('base64url');
  const address = m.address.toLowerCase();
  await sql`DELETE FROM sleet.sessions WHERE expires_at < now()`;
  await sql`INSERT INTO sleet.sessions (token_hash, address, expires_at)
            VALUES (${sha256(token)}, ${address}, ${later(SESSION_SECONDS)})`;
  return { token, address };
}

/** @returns the signed-in address in lower case, or null */
export async function readSession(sql, token) {
  if (typeof token !== 'string' || !/^[\w-]{43}$/.test(token)) return null;
  const rows = await sql`SELECT address FROM sleet.sessions WHERE token_hash = ${sha256(token)} AND expires_at > now()`;
  return rows[0]?.address ?? null;
}

export async function signOut(sql, token, everywhere = false) {
  const address = await readSession(sql, token);
  if (!address) return;
  if (everywhere) await sql`DELETE FROM sleet.sessions WHERE address = ${address}`;
  else await sql`DELETE FROM sleet.sessions WHERE token_hash = ${sha256(token)}`;
}

/** Counts one hit. Returns false once the bucket is over `limit` for this window. */
export async function takeHit(sql, bucket, limit, seconds) {
  const windowAt = new Date(Math.floor(Date.now() / 1000 / seconds) * seconds * 1000).toISOString();
  const rows = await sql`
    INSERT INTO sleet.rate_hits (bucket, window_at) VALUES (${bucket}, ${windowAt})
    ON CONFLICT (bucket, window_at) DO UPDATE SET hits = sleet.rate_hits.hits + 1
    RETURNING hits`;
  if (Math.random() < 0.01) await sql`DELETE FROM sleet.rate_hits WHERE window_at < now() - interval '1 day'`;
  return rows[0].hits <= limit;
}
