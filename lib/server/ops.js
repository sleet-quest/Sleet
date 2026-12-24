// The operator page: what it shows, and the emailed code that opens it.
// Plain functions that take `sql` and `fetch`, so the tests need no Neon.
import { z } from 'zod';

export const Email = z.string().trim().toLowerCase().max(254).pipe(z.email());
export const Code = z.string().trim().regex(/^\d{4,8}$/);

export const isListed = (email, list = process.env.OPS_EMAILS) =>
  (list || '').toLowerCase().split(',').map((v) => v.trim()).filter(Boolean).includes(email);

// ---- numbers

/** When Vercel last called the cron address, whatever came of it. The indexer's own cursor is another row. */
export const markCron = (sql) => sql`
  INSERT INTO sleet.cursors (name, block, updated_at) VALUES ('cron', 0, now())
  ON CONFLICT (name) DO UPDATE SET updated_at = now()`;

export async function readOps(sql) {
  const [cron] = await sql`SELECT extract(epoch FROM updated_at)::float8 AS at FROM sleet.cursors WHERE name = 'cron'`;
  const rows = await sql`
    SELECT 'agents' AS name, count(*)::int AS rows FROM sleet.agents
    UNION ALL SELECT 'agent_versions', count(*)::int FROM sleet.agent_versions
    UNION ALL SELECT 'flakes', count(*)::int FROM sleet.flakes
    UNION ALL SELECT 'flake_marks', count(*)::int FROM sleet.flake_marks
    UNION ALL SELECT 'scores', count(*)::int FROM sleet.scores
    UNION ALL SELECT 'vaults', count(*)::int FROM sleet.vaults
    UNION ALL SELECT 'vault_events', count(*)::int FROM sleet.vault_events
    UNION ALL SELECT 'paper_agents', count(*)::int FROM sleet.paper_agents
    UNION ALL SELECT 'paper_calls', count(*)::int FROM sleet.paper_calls
    UNION ALL SELECT 'assist_log', count(*)::int FROM sleet.assist_log
    UNION ALL SELECT 'sessions', count(*)::int FROM sleet.sessions
    UNION ALL SELECT 'nonces', count(*)::int FROM sleet.nonces
    UNION ALL SELECT 'rate_hits', count(*)::int FROM sleet.rate_hits
    UNION ALL SELECT 'cursors', count(*)::int FROM sleet.cursors
    ORDER BY name`;
  const assist = await sql`
    SELECT engine, count(*)::int AS runs, (count(*) FILTER (WHERE ok))::int AS ok, round(avg(ms))::int AS ms
    FROM sleet.assist_log WHERE at > now() - interval '7 days' GROUP BY engine ORDER BY engine`;
  return { cronAt: cron?.at ?? null, rows, assist };
}

// ---- signing in with Neon Auth over plain HTTP

const base = (jwks) => {
  if (!jwks?.endsWith('/.well-known/jwks.json')) throw new Error('NEON_AUTH_JWKS_URL is not set');
  return jwks.slice(0, -'/.well-known/jwks.json'.length);
};
const ask = (fetch, url, origin, { cookie, body } = {}) => fetch(url, {
  method: body ? 'POST' : 'GET',
  headers: { Origin: origin, ...(body && { 'Content-Type': 'application/json' }), ...(cookie && { Cookie: cookie }) },
  body: body && JSON.stringify(body),
  redirect: 'error',
  cache: 'no-store',
  signal: AbortSignal.timeout(8000),
});

export async function sendCode({ email, origin, jwks = process.env.NEON_AUTH_JWKS_URL, fetch = globalThis.fetch }) {
  const reply = await ask(fetch, `${base(jwks)}/email-otp/send-verification-otp`, origin, { body: { email, type: 'sign-in' } });
  if (!reply.ok) throw new Error(`Neon Auth answered ${reply.status} to a code request`);
}

/** Trades a code for a token of 15 minutes, then ends the Neon session, so the token is all that is left. Null for a wrong code. */
export async function tradeCode({ email, otp, origin, jwks = process.env.NEON_AUTH_JWKS_URL, fetch = globalThis.fetch }) {
  const url = base(jwks);
  const signedIn = await ask(fetch, `${url}/sign-in/email-otp`, origin, { body: { email, otp } });
  if (signedIn.status >= 500) throw new Error(`Neon Auth answered ${signedIn.status} to a code`);
  if (!signedIn.ok) return null;
  const cookie = signedIn.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  try {
    const reply = await ask(fetch, `${url}/token`, origin, { cookie });
    if (!reply.ok) throw new Error(`Neon Auth answered ${reply.status} to a token request`);
    return z.object({ token: z.string().regex(/^[\w-]+\.[\w-]+\.[\w-]+$/) }).parse(await reply.json()).token;
  } finally {
    await ask(fetch, `${url}/sign-out`, origin, { cookie, body: {} }).catch(() => {});
  }
}
