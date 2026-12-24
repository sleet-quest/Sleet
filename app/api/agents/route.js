import { z } from 'zod';
import { sql } from '../../../lib/server/db';
import { BAD, publicRead } from '../../../lib/server/public-read';
import { listAgents, PageNumber } from '../../../lib/server/reads';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const Query = z.strictObject({ page: PageNumber.optional(), show: z.literal('all').optional() });

// Without show=all, only agents that have logged at least one flake.
export const GET = publicRead('agents', async (query) => {
  const q = Query.safeParse(query);
  return q.success ? listAgents(sql, { page: q.data.page, all: q.data.show === 'all' }) : BAD;
});
