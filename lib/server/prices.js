// Stock perp prices from Hyperliquid, with the change since the last closing bell.
import { z } from 'zod';
import { phaseAt } from '../market/clock.js';

const URL = 'https://api.hyperliquid.xyz/info';
export const SYMBOLS = ['TSLA', 'NVDA', 'AAPL', 'GOOGL', 'AMZN', 'META', 'SP500'];
const HOUR = 3_600_000;
const FRESH = 15_000;
const KEEP = 600_000;

const price = z.string().regex(/^\d{1,9}(\.\d{1,12})?$/).refine((v) => Number(v) > 0);
const marketReply = z.tuple([
  z.object({ universe: z.array(z.object({ name: z.string() })) }),
  z.array(z.object({ markPx: z.unknown() })),
]).refine(([meta, list]) => meta.universe.length === list.length);
const candleReply = z.array(z.object({ t: z.number().int(), c: price }));

/** `fetch` and `now` are passed in so the tests need no network and no waiting. */
export function createPrices({ fetch = globalThis.fetch, now = Date.now, bell = (s) => phaseAt(s).lastClose } = {}) {
  let good = null; // { at, bell, prices }
  let tried = -Infinity;
  let pending = null;
  let closes = { bell: 0, by: {} };

  const ask = async (body) => {
    const reply = await fetch(URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
      cache: 'no-store',
    });
    if (!reply.ok) throw new Error(`Hyperliquid answered ${reply.status}`);
    return reply.json();
  };

  // The candle that ends at the bell never changes, so each one is fetched once.
  const readCloses = async (at) => {
    if (closes.bell !== at) closes = { bell: at, by: {} };
    if (!at) return {};
    const { by } = closes;
    const endTime = at * 1000;
    const startTime = endTime - HOUR;
    await Promise.allSettled(SYMBOLS.filter((s) => !by[s]).map(async (s) => {
      const req = { coin: `xyz:${s}`, interval: '1h', startTime, endTime: endTime - 1 };
      const candle = candleReply.parse(await ask({ type: 'candleSnapshot', req })).find((c) => c.t === startTime);
      if (candle) by[s] = candle.c;
    }));
    return by;
  };

  const load = async () => {
    const at = now();
    const last = bell(Math.floor(at / 1000));
    const [reply, before] = await Promise.all([ask({ type: 'metaAndAssetCtxs', dex: 'xyz' }), readCloses(last)]);
    const [{ universe }, list] = marketReply.parse(reply);
    const prices = [];
    for (const symbol of SYMBOLS) {
      const mark = price.safeParse(list[universe.findIndex((u) => u.name === `xyz:${symbol}`)]?.markPx);
      if (!mark.success) continue;
      const change = before[symbol] ? (Number(mark.data) / Number(before[symbol]) - 1) * 100 : null;
      prices.push({ symbol, price: Number(mark.data).toFixed(2), change: change === null ? null : change.toFixed(2) });
    }
    if (!prices.length) throw new Error('Hyperliquid sent none of our symbols');
    good = { at, bell: last || null, prices };
  };

  /** { at, bell, prices } with `at` in ms and `bell` in seconds. An empty list means not available. */
  return async function getPrices() {
    if (now() - tried >= FRESH) {
      tried = now();
      pending = load()
        .catch((error) => console.error('[prices]', error.message))
        .finally(() => { pending = null; });
    }
    if (pending) await pending;
    return good && now() - good.at <= KEEP ? good : { at: null, bell: null, prices: [] };
  };
}

export const getPrices = createPrices();
