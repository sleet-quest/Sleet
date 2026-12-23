import 'server-only';
import { neon } from '@neondatabase/serverless';

let client;
/** sql`select ${value}` always sends values as parameters. Never build SQL from strings. */
export function sql(strings, ...values) {
  if (!client) {
    if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');
    client = neon(process.env.DATABASE_URL);
  }
  return client(strings, ...values);
}
