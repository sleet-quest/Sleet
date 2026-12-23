// Typed amounts to bigint and back. No floats anywhere.
import { formatUnits, parseUnits } from 'viem';

/** "0.004" -> 4000000000000000n. Null when it is not a plain decimal the asset can hold. */
export function parseAmount(text, decimals = 18) {
  const value = text.trim();
  if (!/^(\d{1,60}(\.\d*)?|\.\d+)$/.test(value)) return null;
  if ((value.split('.')[1] ?? '').length > decimals) return null; // parseUnits would round it
  return parseUnits(value.replace(/\.$/, ''), decimals);
}

const UINT128 = 2n ** 128n - 1n;

/** Why this amount cannot be used, in plain words, or null when it can. The contract stores uint128. */
export function amountProblem(text, decimals = 18) {
  const value = (text ?? '').trim();
  if (!value) return 'Enter an amount.';
  if (value.includes(',')) return 'Use a point, not a comma, like 0.01.';
  const amount = parseAmount(value, decimals);
  if (amount === null) {
    const places = /^\d*\.(\d+)$/.exec(value)?.[1].length ?? 0;
    return places > decimals ? `Use at most ${decimals} digits after the point.` : 'Write the amount like 0.01, with a point.';
  }
  if (amount === 0n) return 'Enter an amount above zero.';
  if (amount > UINT128) return 'This amount is too large.';
  return null;
}

/** At least `places` decimals, and more when the value needs them, so nothing is rounded away. */
export function showAmount(value, places = 3, decimals = 18) {
  const [whole, part = ''] = formatUnits(value, decimals).split('.');
  const digits = part.padEnd(places, '0');
  return digits ? `${whole}.${digits}` : whole;
}
