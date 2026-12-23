import { cookies } from 'next/headers';
import { z } from 'zod';
import { NONCE_COOKIE, SESSION_COOKIE, SESSION_SECONDS, signIn } from '../../../../lib/server/auth';
import { chainClient } from '../../../../lib/server/chain';
import { sql } from '../../../../lib/server/db';
import { allow, fail, json, readJson, route, sameOrigin, siteUrl } from '../../../../lib/server/http';

const Body = z.strictObject({ message: z.string().max(2000), signature: z.string().max(20002) });

export const POST = route(async (request) => {
  if (!sameOrigin(request)) return fail('wrong_site', 403);
  if (!(await allow(request, 'verify', 10, 300))) return fail('slow_down', 429);
  const body = Body.safeParse(await readJson(request, 24576));
  if (!body.success) return fail('bad_request', 400);

  const jar = await cookies();
  const result = await signIn(sql, chainClient, {
    ...body.data, cookieNonce: jar.get(NONCE_COOKIE)?.value, siteUrl: siteUrl(),
  });
  jar.delete({ name: NONCE_COOKIE, path: '/api/auth' });
  if (result.error) return fail(result.error, 401);

  jar.set(SESSION_COOKIE, result.token, {
    httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: SESSION_SECONDS,
  });
  return json({ address: result.address });
});
