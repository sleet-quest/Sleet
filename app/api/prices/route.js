import { json, route } from '../../../lib/server/http';
import { pricesNow } from '../../../lib/server/stored-prices';

export const dynamic = 'force-dynamic';

export const GET = route(async () => json({ source: 'Hyperliquid stock perps', ...(await pricesNow()) }));
