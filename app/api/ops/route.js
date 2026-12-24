import { sql } from '../../../lib/server/db';
import { allow, fail, json, route } from '../../../lib/server/http';
import { operatorFrom } from '../../../lib/server/neon-auth';
import { readOps } from '../../../lib/server/ops';
import { pricesNow } from '../../../lib/server/stored-prices';
import { readCursor } from '../../../lib/server/reads';

export const GET = route(async (request) => {
  if (!(await allow(request, 'ops', 60, 60))) return fail('slow_down', 429);
  if (!(await operatorFrom(request))) return fail('not_allowed', 401);
  const [cursor, stored, prices] = await Promise.all([readCursor(sql), readOps(sql), pricesNow()]);
  return json({ now: Date.now() / 1000, cursor, ...stored, priceAt: prices.at ? prices.at / 1000 : null, prices: prices.prices.length });
});
