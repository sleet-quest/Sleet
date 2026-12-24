import { sql } from '../../../lib/server/db';
import { allow, fail, json, route } from '../../../lib/server/http';
import { CACHE, freshenLater } from '../../../lib/server/public-read';
import { readStatus, within } from '../../../lib/server/reads';

export const dynamic = 'force-dynamic';
export const maxDuration = 60; // the indexer may run after the answer

const LIMIT = 2500; // ms for the database; the answer is due within 3 seconds

/** Only what is stored. It never asks for a price, and the indexer wakes up after the answer. */
export const GET = route(async (request) => {
  if (new URL(request.url).search) return fail('bad_request', 400);
  const got = await within(LIMIT, Promise.all([allow(request, 'status', 120, 60), readStatus(sql)]));
  if (got && !got[0]) return fail('slow_down', 429);
  freshenLater();
  return got ? json(got[1], 200, CACHE) : fail('database_slow', 503);
});
