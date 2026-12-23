// Reown AppKit 2 + wagmi 3, locked to Robinhood Chain (4663). Built and rendered before delivery.
import { cookieStorage, createStorage, http } from 'wagmi';
import { WagmiAdapter } from '@reown/appkit-adapter-wagmi';
import { robinhood } from '@reown/appkit/networks';

// This id is public by design and is protected by the domain allowlist at dashboard.reown.com.
export const projectId = process.env.NEXT_PUBLIC_REOWN_PROJECT_ID || '10e1534b4ca2da97d9ae740d9613e2c4';
export const chain = robinhood;
export const networks = [robinhood];

export const wagmiAdapter = new WagmiAdapter({
  projectId,
  networks,
  ssr: true,
  storage: createStorage({ storage: cookieStorage }),
  transports: { [robinhood.id]: http(process.env.NEXT_PUBLIC_RPC_URL || 'https://rpc.mainnet.chain.robinhood.com') },
});
export const wagmiConfig = wagmiAdapter.wagmiConfig;
