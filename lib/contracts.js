// Addresses come from the environment, so a redeploy only needs new values there.
import { getAddress, isAddress } from 'viem';
import clockAbi from '../data/abi/SleetClock.json' with { type: 'json' };
import registryAbi from '../data/abi/SleetRegistry.json' with { type: 'json' };
import vaultAbi from '../data/abi/SleetVault.json' with { type: 'json' };
import factoryAbi from '../data/abi/SleetVaultFactory.json' with { type: 'json' };

const read = (v) => (v && isAddress(v.trim(), { strict: false }) ? getAddress(v.trim()) : null);

export const clock = { address: read(process.env.NEXT_PUBLIC_CLOCK_ADDRESS), abi: clockAbi };
export const registry = { address: read(process.env.NEXT_PUBLIC_REGISTRY_ADDRESS), abi: registryAbi };
export const factory = { address: read(process.env.NEXT_PUBLIC_FACTORY_ADDRESS), abi: factoryAbi };
export const vault = (address) => ({ address: getAddress(address), abi: vaultAbi });
export const tokenAddress = read(process.env.NEXT_PUBLIC_TOKEN_ADDRESS);
export const startBlock = BigInt(process.env.NEXT_PUBLIC_START_BLOCK || 0);

/** False until all three contracts are deployed. Show "Contracts are not deployed yet" while false. */
export const contractsReady = Boolean(clock.address && registry.address && factory.address);

/** Same order as SleetVault.Verdict. */
export const VERDICTS = [
  ['ok', 'This spend would go through.'],
  ['vault_frozen', 'The owner has frozen this vault.'],
  ['agent_frozen', 'The owner has frozen this agent.'],
  ['no_policy', 'This agent has no limit for this asset.'],
  ['expired', 'The agent’s permission has expired.'],
  ['recipient_not_allowed', 'This address is not on the agent’s list.'],
  ['zero_amount', 'Enter an amount above zero.'],
  ['over_spend_limit', 'This is more than one spend may be right now.'],
  ['over_day_limit', 'This would pass today’s limit.'],
  ['over_lifetime_limit', 'This would pass the total limit.'],
  ['low_balance', 'The vault does not hold enough.'],
];
