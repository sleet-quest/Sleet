import { allow, fail, json, readJson, route } from '../../../../lib/server/http';
import { sql } from '../../../../lib/server/db';
import { agentOf, Call, CallKey, takeCall } from '../../../../lib/server/paper';
import { pricesNow } from '../../../../lib/server/stored-prices';

const STATUS = { slow_down: 429, no_price: 503 };

// For programs, not browsers: a key and no cookies, so there is no origin to check.
export const POST = route(async (request) => {
  if (!(await allow(request, 'paper-call', 240, 60))) return fail('slow_down', 429);
  const body = Call.safeParse(await readJson(request, 512));
  const callKey = CallKey.safeParse(request.headers.get('idempotency-key'));
  const agent = await agentOf(sql, request.headers.get('authorization'));
  // counted only when the key is wrong, so one bad program does not lock out a good one beside it
  if (!agent) return (await allow(request, 'paper-bad-key', 20, 3600)) ? fail('bad_key', 401) : fail('slow_down', 429);
  if (!callKey.success) return fail('bad_idempotency_key', 400);
  if (!body.success) return fail('bad_request', 400);
  const { call, repeated, error } = await takeCall(sql, agent, callKey.data, body.data, { getPrices: pricesNow });
  if (error) return fail(error, STATUS[error]);
  return json(call, 200, { 'Idempotent-Replayed': String(repeated) });
});
