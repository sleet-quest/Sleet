import { json, route } from '../../../lib/server/http';

export const dynamic = 'force-dynamic';

// The indexer (prompt 05) fills this. A row will be
// { id, name, days, netBps, worstBps, indexBps, flakes }, with null where there is no score yet.
export const GET = route(async () => json({ agents: [] }));
