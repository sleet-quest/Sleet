import { z } from 'zod';
import { sql } from '../../../../lib/server/db';
import { BAD, publicRead } from '../../../../lib/server/public-read';
import { getAgent, Id, Version } from '../../../../lib/server/reads';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const Query = z.strictObject({ version: Version.optional() });

export const GET = publicRead('agent', async (query, params) => {
  const id = Id.safeParse(params.id);
  const q = Query.safeParse(query);
  return id.success && q.success ? getAgent(sql, id.data, q.data.version) : BAD;
});
