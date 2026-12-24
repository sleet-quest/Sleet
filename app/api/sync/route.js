import { z } from 'zod';
import { contractsReady } from '../../../lib/contracts';
import { sync } from '../../../lib/server/job';
import { allow, fail, json, readJson, route, sameOrigin } from '../../../lib/server/http';

const Body = z.strictObject({ hash: z.string().regex(/^0x[0-9a-fA-F]{64}$/).transform((v) => v.toLowerCase()) });

// No sign-in: it takes only a hash, and everything stored is read from the chain.
export const POST = route(async (request) => {
  if (!sameOrigin(request)) return fail('wrong_site', 403);
  if (!(await allow(request, 'sync', 20, 60))) return fail('slow_down', 429);
  const body = Body.safeParse(await readJson(request, 512));
  if (!body.success) return fail('bad_request', 400);
  if (!contractsReady) return fail('not_deployed', 503);
  const events = await sync(body.data.hash);
  return events === null ? fail('not_found', 404) : json({ events });
});
