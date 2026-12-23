import 'server-only';
import { createHmac } from 'node:crypto';
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { sql } from './db';
import { readSession, SESSION_COOKIE, takeHit } from './auth';

export const siteUrl = () => process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';

export const json = (body, status = 200, headers = {}) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });

export const fail = (code, status) => json({ error: code }, status);

/** Browsers always send Origin on a cross-site POST, so a foreign page is turned away here. */
export const sameOrigin = (request) => request.headers.get('origin') === new URL(siteUrl()).origin;

// Vercel sets these two headers itself and drops any a visitor sends.
const ip = (request) => request.headers.get('x-real-ip') || request.headers.get('x-vercel-forwarded-for') || 'local';

/** Stores a keyed hash, never the address itself. */
export function allow(request, name, limit, seconds) {
  const secret = process.env.RATE_LIMIT_SECRET;
  if (!secret) throw new Error('RATE_LIMIT_SECRET is not set');
  const who = createHmac('sha256', secret).update(ip(request)).digest('hex').slice(0, 32);
  return takeHit(sql, `${name}:${who}`, limit, seconds);
}

/** Reads a JSON body with a hard size limit. Returns null when it is too big or not JSON. */
export async function readJson(request, max = 8192) {
  if (!request.headers.get('content-type')?.startsWith('application/json') || !request.body) return null;
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return null;
  }
}

export async function currentWallet() {
  return readSession(sql, (await cookies()).get(SESSION_COOKIE)?.value);
}

/** Wrap every handler: errors are logged on the server and never shown to a visitor. */
export const route = (handler) => async (request, context) => {
  try {
    return await handler(request, context);
  } catch (error) {
    console.error(`[${request.method} ${new URL(request.url).pathname}]`, error);
    return fail('server_error', 500);
  }
};
