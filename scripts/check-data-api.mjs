// Proves the Neon Data API gives a stranger nothing from the private tables.
// Run: node --env-file=.env.local scripts/check-data-api.mjs
const PATHS = ['/sessions', '/nonces', '/flakes'];
const FIX = 'In Neon, the Data API must expose the schema "public" only. Then run db/01_schema.sql again in the SQL Editor.';

const base = process.env.NEON_DATA_API_URL?.replace(/\/+$/, '');
if (!base) {
  console.log('FAIL  NEON_DATA_API_URL is not set in .env.local');
  process.exit(1);
}

let failed = 0;
for (const path of PATHS) {
  let line;
  let ok = false;
  try {
    const reply = await fetch(base + path, { redirect: 'manual', signal: AbortSignal.timeout(15_000) });
    // The body is not printed: if this door were open it would hold private rows.
    await reply.body?.cancel();
    ok = [400, 401, 403, 404].includes(reply.status);
    line = `status ${reply.status}`;
  } catch (error) {
    line = `no answer (${error.name})`;
  }
  if (!ok) failed += 1;
  console.log(`${ok ? 'pass' : 'FAIL'}  ${path} without a token: ${line}`);
}
console.log(failed ? `\n${failed} failed. ${FIX}` : '\nThe Data API is shut');
process.exitCode = failed ? 1 : 0;
