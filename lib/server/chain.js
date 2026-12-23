import 'server-only';
import { createPublicClient, http } from 'viem';
import { robinhood } from 'viem/chains';

export const chainClient = createPublicClient({
  chain: robinhood,
  transport: http(process.env.RPC_URL || 'https://rpc.mainnet.chain.robinhood.com', { timeout: 8000, retryCount: 2 }),
});
