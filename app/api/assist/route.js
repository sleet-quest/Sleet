import { z } from 'zod';
import { MAX_TEXT } from '../../../lib/assist-parse';
import { assist, logRuns } from '../../../lib/server/assist';
import { sql } from '../../../lib/server/db';
import { allow, fail, json, readJson, route, sameOrigin } from '../../../lib/server/http';

export const maxDuration = 30;

const Body = z.strictObject({ text: z.string().max(MAX_TEXT).refine((v) => v.trim() !== '') });

// No sign-in: the answer is only a draft, which the visitor corrects and signs with their own wallet.
export const POST = route(async (request) => {
  if (!sameOrigin(request)) return fail('wrong_site', 403);
  if (!(await allow(request, 'assist', 10, 60))) return fail('slow_down', 429);
  const body = Body.safeParse(await readJson(request, 4096));
  if (!body.success) return fail('bad_request', 400);
  const { reading, runs } = await assist(body.data.text);
  await logRuns(sql, runs).catch((error) => console.error('[assist log]', error.name));
  return json(reading);
});
