import 'server-only';
import { after } from 'next/server';
import { sql } from './db';
import { getPrices } from './prices';
import { markPrices } from './reads';

let marked = 0;

/** getPrices for the routes. New prices also leave their time in Postgres, after the answer, for /api/status. */
export async function pricesNow() {
  const prices = await getPrices();
  if (prices.at > marked) {
    marked = prices.at;
    after(() => markPrices(sql, prices.at).catch((error) => console.error('[prices]', error.message)));
  }
  return prices;
}
