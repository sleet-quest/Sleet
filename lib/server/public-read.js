import 'server-only';
import { freshen } from './job';
import { allow, fail, json, route } from './http';

const CACHE = { 'Cache-Control': 'public, max-age=0, s-maxage=15, stale-while-revalidate=60' };
export const BAD = Symbol('bad request');

/** A public GET: counted, cached for 15 seconds, and it wakes the indexer when our copy is old. */
export const publicRead = (name, read) => route(async (request, context) => {
  if (!(await allow(request, name, 120, 60))) return fail('slow_down', 429);
  const query = Object.fromEntries(new URL(request.url).searchParams);
  const body = await read(query, await context.params);
  if (body === BAD) return fail('bad_request', 400);
  await freshen();
  return body ? json(body, 200, CACHE) : fail('not_found', 404);
});
