import { z } from 'zod';
import { sql } from '../../../../../lib/server/db';
import { BAD, publicRead } from '../../../../../lib/server/public-read';
import { Address, Before, vaultHistory } from '../../../../../lib/server/reads';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const Query = z.strictObject({ before: Before.optional() });

export const GET = publicRead('history', async (query, params) => {
  const address = Address.safeParse(params.address);
  const q = Query.safeParse(query);
  return address.success && q.success ? vaultHistory(sql, address.data, q.data.before) : BAD;
});
