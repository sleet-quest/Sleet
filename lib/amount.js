// Typed amounts to bigint and back. No floats anywhere.
import { formatUnits, parseUnits } from 'viem';

/** "0.004" -> 4000000000000000n. Null when it is not a plain decimal the asset can hold. */
export function parseAmount(text, decimals = 18) {
  const value = text.trim();
  if (!/^(\d{1,30}(\.\d*)?|\.\d+)$/.test(value)) return null;
  if ((value.split('.')[1] ?? '').length > decimals) return null; // parseUnits would round it
  return parseUnits(value.replace(/\.$/, ''), decimals);
}

/** At least `places` decimals, and more when the value needs them, so nothing is rounded away. */
export function showAmount(value, places = 3, decimals = 18) {
  const [whole, part = ''] = formatUnits(value, decimals).split('.');
  const digits = part.padEnd(places, '0');
  return digits ? `${whole}.${digits}` : whole;
}
