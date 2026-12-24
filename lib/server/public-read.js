import 'server-only';
import { after } from 'next/server';
import { freshen } from './job';
import { allow, fail, json, route } from './http';

export const CACHE = { 'Cache-Control': 'public, max-age=0, s-maxage=15, stale-while-revalidate=60' };
export const BAD = Symbol('bad request');

/** Looks at the age of our copy once the answer is on its way, so no visitor waits for that. */
export const freshenLater = () => after(() => freshen().catch((error) => console.error('[index]', error.message)));

/** A public GET: counted, cached for 15 seconds, and it wakes the indexer when our copy is old. */
export const publicRead = (name, read) => route(async (request, context) => {
  if (!(await allow(request, name, 120, 60))) return fail('slow_down', 429);
  const query = Object.fromEntries(new URL(request.url).searchParams);
  const body = await read(query, await context.params);
  if (body === BAD) return fail('bad_request', 400);
  freshenLater();
  return body ? json(body, 200, CACHE) : fail('not_found', 404);
});
