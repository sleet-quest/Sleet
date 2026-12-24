import { z } from 'zod';
import { sql } from '../../../../../lib/server/db';
import { BAD, publicRead } from '../../../../../lib/server/public-read';
import { Before, Id, listFlakes, Version } from '../../../../../lib/server/reads';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const Query = z.strictObject({ before: Before.optional(), version: Version.optional() });

export const GET = publicRead('flakes', async (query, params) => {
  const id = Id.safeParse(params.id);
  const q = Query.safeParse(query);
  return id.success && q.success ? listFlakes(sql, id.data, { version: q.data.version, from: q.data.before }) : BAD;
});
