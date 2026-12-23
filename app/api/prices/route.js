import { json, route } from '../../../lib/server/http';
import { getPrices } from '../../../lib/server/prices';

export const dynamic = 'force-dynamic';

export const GET = route(async () => json({ source: 'Hyperliquid stock perps', ...(await getPrices()) }));
