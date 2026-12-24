import { z } from 'zod';
import { allow, fail, json, readJson, route, sameOrigin, siteUrl } from '../../../../lib/server/http';
import { Code, Email, isListed, tradeCode } from '../../../../lib/server/ops';

const Body = z.strictObject({ email: Email, otp: Code });

export const POST = route(async (request) => {
  if (!sameOrigin(request)) return fail('wrong_site', 403);
  if (!(await allow(request, 'ops-token', 10, 900))) return fail('slow_down', 429);
  const body = Body.safeParse(await readJson(request, 512));
  if (!body.success) return fail('bad_request', 400);
  const { email, otp } = body.data;
  const token = isListed(email) ? await tradeCode({ email, otp, origin: new URL(siteUrl()).origin }) : null;
  return token ? json({ token }) : fail('wrong_code', 401);
});
