// Rebuilds an agent's record from its Flake events, the way SleetRegistry.logFlake packs it.
import { encodeAbiParameters, hexToString, keccak256, parseAbiParameters, zeroHash } from 'viem';

const PACK = parseAbiParameters('bytes32, uint256, uint32, uint256, bytes32, uint16, uint128, bytes32, uint40');

/** One link: the hash of the hash before it and everything in this flake. */
export const packFlake = (previous, f) =>
  keccak256(encodeAbiParameters(PACK, [
    previous, f.agentId, f.version, f.index, f.symbol, f.weightBps, f.priceE8, f.reasonHash, f.at,
  ]));

/** Tickers come off the chain, so only plain characters are kept. */
export function symbolText(bytes32) {
  const text = hexToString(bytes32).replace(/\0+$/, '');
  return /^[A-Z0-9.]{1,12}$/.test(text) ? text : 'UNKNOWN';
}

/**
 * @param flakes decoded Flake arguments in any order
 * Returns { pack, count, broken }, where broken is the first index that is missing, repeated or does
 * not hash to what its event says, or null.
 */
export function replay(flakes) {
  const list = [...flakes].sort((a, b) => (a.index < b.index ? -1 : Number(a.index > b.index)));
  let pack = zeroHash;
  let broken = null;
  list.forEach((f, i) => {
    pack = packFlake(pack, f);
    if (broken === null && (f.index !== BigInt(i) || f.pack !== pack)) broken = i;
  });
  return { pack, count: list.length, broken };
}
