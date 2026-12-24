import { after } from 'next/server';
import { z } from 'zod';
import { allow, fail, json, readJson, route, sameOrigin, siteUrl } from '../../../../lib/server/http';
import { Email, isListed, sendCode } from '../../../../lib/server/ops';

const Body = z.strictObject({ email: Email });

/** The answer is the same for every address, and as fast, so nobody can find out which one is listed. */
export const POST = route(async (request) => {
  if (!sameOrigin(request)) return fail('wrong_site', 403);
  if (!(await allow(request, 'ops-code', 5, 900))) return fail('slow_down', 429);
  const body = Body.safeParse(await readJson(request, 512));
  if (!body.success) return fail('bad_request', 400);
  const { email } = body.data;
  if (isListed(email)) after(() => sendCode({ email, origin: new URL(siteUrl()).origin }).catch((error) => console.error('[ops code]', error.message)));
  return json({ asked: true });
});
