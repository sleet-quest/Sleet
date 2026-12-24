import { createHash, timingSafeEqual } from 'node:crypto';
import { fail, json, route } from '../../../../lib/server/http';
import { sql } from '../../../../lib/server/db';
import { runJob } from '../../../../lib/server/job';
import { markCron } from '../../../../lib/server/ops';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Hashing first makes both sides the same length, which timingSafeEqual needs.
const digest = (text) => createHash('sha256').update(text).digest();

export const GET = route(async (request) => {
  const secret = process.env.CRON_SECRET;
  if (!secret) throw new Error('CRON_SECRET is not set');
  if (!timingSafeEqual(digest(request.headers.get('authorization') ?? ''), digest(`Bearer ${secret}`))) return fail('not_allowed', 401);
  await markCron(sql);
  return json(await runJob());
});
