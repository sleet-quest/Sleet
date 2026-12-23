import { cookies } from 'next/headers';
import { issueNonce, NONCE_COOKIE, NONCE_SECONDS } from '../../../../lib/server/auth';
import { sql } from '../../../../lib/server/db';
import { allow, fail, json, route, sameOrigin } from '../../../../lib/server/http';

export const POST = route(async (request) => {
  if (!sameOrigin(request)) return fail('wrong_site', 403);
  if (!(await allow(request, 'nonce', 20, 300))) return fail('slow_down', 429);
  const nonce = await issueNonce(sql);
  (await cookies()).set(NONCE_COOKIE, nonce, {
    httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/api/auth', maxAge: NONCE_SECONDS,
  });
  return json({ nonce });
});
