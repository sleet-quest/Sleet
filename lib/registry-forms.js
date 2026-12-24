// What the registry forms take in. The contract counts bytes, not letters.
import { keccak256, stringToBytes } from 'viem';

export const MAX = { name: 48, model: 48, uri: 200 };
const size = (text) => stringToBytes(text).length;

export function textProblem(text, most) {
  const value = text.trim();
  if (!value) return 'Fill this in.';
  if (/\p{Cc}/u.test(value)) return 'Use one line of plain text.';
  return size(value) > most ? `This is ${size(value)} bytes. The contract takes at most ${most}.` : null;
}

/** An empty link is fine. */
export function linkProblem(text) {
  const value = text.trim();
  if (!value) return null;
  if (size(value) > MAX.uri) return `This is ${size(value)} bytes. The contract takes at most ${MAX.uri}.`;
  return safeLink(value) ? null : 'Use a full address that starts with https://';
}

/** The link if it is plain https, or null. Links come off the chain, so anything else stays text. */
export function safeLink(text) {
  try {
    const url = new URL(text);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

/** keccak256 of the exact text as UTF-8, spaces and line breaks included. */
export const fingerprint = (prompt) => keccak256(stringToBytes(prompt));
