// Checks that the site's database role is the limited one and that its locks hold.
// Run: node --env-file=.env.local scripts/check-db.mjs
// Prints results only, never the connection string or a database message. Changes nothing.
import { readFileSync } from 'node:fs';
import { Client } from '@neondatabase/serverless';

const SCHEMA = 'Run db/01_schema.sql and then db/02_app_role.sql again in the Neon SQL Editor.';
const ROLE = 'Run db/02_app_role.sql again in the Neon SQL Editor.';
const schema = readFileSync(new URL('../db/01_schema.sql', import.meta.url), 'utf8');
const TABLES = [...schema.matchAll(/CREATE TABLE IF NOT EXISTS sleet\.(\w+)/g)].map((m) => m[1]);

let failed = 0;
const report = (ok, name, fix) => {
  if (!ok) failed += 1;
  console.log(`${ok ? 'pass' : 'FAIL'}  ${name}${ok ? '' : `\n      ${fix}`}`);
};

if (!process.env.DATABASE_URL) {
  console.log('FAIL  DATABASE_URL is not set in .env.local');
  process.exit(1);
}

let client;
/** Runs one statement in a transaction that is always rolled back. Returns 'allowed' or the error code. */
async function attempt(text) {
  await client.query('BEGIN');
  try {
    await client.query(text);
    return 'allowed';
  } catch (error) {
    if (!error.code) throw error;
    return error.code;
  } finally {
    await client.query('ROLLBACK');
  }
}

try {
  client = new Client(process.env.DATABASE_URL);
  client.on('error', () => {}); // a refused sign-in also closes the socket, which would crash the script
  await client.connect();

  const { rows: [me] } = await client.query(`
    SELECT current_user::text AS name, r.rolsuper OR r.rolbypassrls AS strong
    FROM pg_roles r WHERE r.rolname = current_user`);
  report(me.name === 'sleet_app', 'the role is sleet_app', 'Use the sleet_app user in DATABASE_URL, not the project owner.');
  report(!me.strong, 'the role cannot step around row security', 'Use a role made by db/02_app_role.sql in DATABASE_URL.');

  // pg_class can be read by every role, so a missing table and a missing right look different here
  const { rows } = await client.query(
    `SELECT t AS name, EXISTS (
       SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'sleet' AND c.relname = t AND c.relkind = 'r') AS there
     FROM unnest($1::text[]) t`, [TABLES]);
  for (const row of rows) report(row.there, `table sleet.${row.name} exists`, SCHEMA);

  for (const table of TABLES) {
    const code = await attempt(`SELECT 1 FROM sleet.${table} LIMIT 1`);
    report(code === 'allowed', `sleet.${table} can be read`, code === '42P01' ? SCHEMA : ROLE);
  }

  // 42501 is "permission denied". Any other answer means the lock was not what stopped it.
  for (const [name, text] of [
    ['UPDATE on sleet.flakes is refused', 'UPDATE sleet.flakes SET weight_bps = weight_bps WHERE false'],
    ['DELETE on sleet.vault_events is refused', 'DELETE FROM sleet.vault_events WHERE false'],
  ]) report((await attempt(text)) === '42501', name, `The lock is open. ${ROLE} If it still fails, the role has extra rights to revoke.`);
} catch (error) {
  // Only a code: a driver message can repeat parts of the connection string.
  report(false, 'the database answers', error.code === '28P01'
    ? 'Neon refused the user or password. Set the password of sleet_app again and put the same one in DATABASE_URL.'
    : `Error code ${error.code || error.name || 'unknown'}. Check DATABASE_URL and that the Neon project is awake.`);
} finally {
  await client?.end().catch(() => {});
}

console.log(failed ? `\n${failed} failed` : '\nAll database checks passed');
process.exitCode = failed ? 1 : 0;
