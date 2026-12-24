import { cookies } from 'next/headers';
import { SESSION_COOKIE, signOut } from '../../../../lib/server/auth';
import { sql } from '../../../../lib/server/db';
import { allow, currentWallet, fail, json, route, sameOrigin } from '../../../../lib/server/http';

export const GET = route(async () => json({ address: await currentWallet() }));

export const DELETE = route(async (request) => {
  if (!sameOrigin(request)) return fail('wrong_site', 403);
  if (!(await allow(request, 'sign-out', 30, 60))) return fail('slow_down', 429);
  const jar = await cookies();
  await signOut(sql, jar.get(SESSION_COOKIE)?.value, new URL(request.url).searchParams.has('everywhere'));
  jar.delete({ name: SESSION_COOKIE, path: '/', secure: process.env.NODE_ENV === 'production' });
  return json({ address: null });
});
