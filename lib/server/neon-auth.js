import 'server-only';
import { createRemoteJWKSet, jwtVerify } from 'jose';

// Neon Auth guards one door only: the operator page at /ops. Visitors use their wallet.
let keys;

/** @returns the operator's email, or null. Being signed in is not enough: the email must be listed. */
export async function operatorFrom(request) {
  const token = request.headers.get('authorization')?.match(/^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/)?.[1];
  const url = process.env.NEON_AUTH_JWKS_URL;
  if (!token || !url) return null;
  keys ??= createRemoteJWKSet(new URL(url));
  try {
    const { payload } = await jwtVerify(token, keys, {
      algorithms: ['EdDSA'],
      issuer: new URL(url).origin,
      audience: new URL(url).origin,
      requiredClaims: ['sub', 'exp', 'email'],
    });
    const listed = (process.env.OPS_EMAILS || '').toLowerCase().split(',').map((v) => v.trim()).filter(Boolean);
    const email = String(payload.email).toLowerCase();
    if (payload.emailVerified !== true) return null;
    return listed.includes(email) ? email : null;
  } catch {
    return null;
  }
}
