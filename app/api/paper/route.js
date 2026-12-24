import { currentWallet, allow, fail, json, readJson, route, sameOrigin } from '../../../lib/server/http';
import { sql } from '../../../lib/server/db';
import { AgentId, createAgent, listPaper, NewAgent, revokeKey } from '../../../lib/server/paper';

export const maxDuration = 30;

/** The signed-in wallet's own paper agents. */
export const GET = route(async (request) => {
  if (!(await allow(request, 'paper-read', 60, 60))) return fail('slow_down', 429);
  const owner = await currentWallet();
  if (!owner) return fail('sign_in', 401);
  return json({ agents: await listPaper(sql, owner) });
});

export const POST = route(async (request) => {
  if (!sameOrigin(request)) return fail('wrong_site', 403);
  if (!(await allow(request, 'paper-write', 20, 600))) return fail('slow_down', 429);
  const body = NewAgent.safeParse(await readJson(request, 1024));
  if (!body.success) return fail('bad_request', 400);
  const owner = await currentWallet();
  if (!owner) return fail('sign_in', 401);
  const made = await createAgent(sql, owner, body.data);
  return made ? json(made, 201) : fail('too_many', 409);
});

/** Revokes the key. The record stays. */
export const DELETE = route(async (request) => {
  if (!sameOrigin(request)) return fail('wrong_site', 403);
  if (!(await allow(request, 'paper-write', 20, 600))) return fail('slow_down', 429);
  const body = AgentId.safeParse(await readJson(request, 256));
  if (!body.success) return fail('bad_request', 400);
  const owner = await currentWallet();
  if (!owner) return fail('sign_in', 401);
  return (await revokeKey(sql, owner, body.data.id)) ? json({ revoked: true }) : fail('not_found', 404);
});
