import { currentWallet, allow, fail, json, readJson, route, sameOrigin } from '../../../../lib/server/http';
import { sql } from '../../../../lib/server/db';
import { AgentId, replaceKey } from '../../../../lib/server/paper';

/** A new key for an agent whose key was lost or revoked. */
export const POST = route(async (request) => {
  if (!sameOrigin(request)) return fail('wrong_site', 403);
  if (!(await allow(request, 'paper-write', 20, 600))) return fail('slow_down', 429);
  const body = AgentId.safeParse(await readJson(request, 256));
  if (!body.success) return fail('bad_request', 400);
  const owner = await currentWallet();
  if (!owner) return fail('sign_in', 401);
  const made = await replaceKey(sql, owner, body.data.id);
  return made ? json(made) : fail('not_found', 404);
});
