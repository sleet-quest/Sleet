import { sql } from '../../../lib/server/db';
import { getPrices } from '../../../lib/server/prices';
import { BAD, publicRead } from '../../../lib/server/public-read';
import { readCursor } from '../../../lib/server/reads';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export const GET = publicRead('status', async (query) => {
  if (Object.keys(query).length) return BAD;
  const [cursor, prices] = await Promise.all([readCursor(sql), getPrices()]);
  return { ...cursor, lastPriceAt: prices.at ? new Date(prices.at).toISOString() : null };
});
