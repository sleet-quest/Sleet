'use client';
import { useState } from 'react';
import { createAppKit } from '@reown/appkit/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { WagmiProvider, cookieToInitialState } from 'wagmi';
import { chain, networks, projectId, wagmiAdapter, wagmiConfig } from '../lib/wallet/config';

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';

// Module scope on purpose: AppKit must be created once, never inside a render.
createAppKit({
  adapters: [wagmiAdapter],
  networks,
  defaultNetwork: chain,
  chainImages: { [chain.id]: '/chains/robinhood.svg' }, // AppKit has no picture for 4663
  allowUnsupportedChain: true, // on another chain our header says so and switches; AppKit's own window would cover it
  projectId,
  metadata: {
    name: 'Sleet',
    description: 'Vaults that tighten an AI agent’s spending limits when the market shuts.',
    url: siteUrl, // must equal the real domain or wallets show a warning
    icons: [`${siteUrl}/icon.png`],
  },
  // no send or receive: money moves only through our own Deposit and Withdraw
  features: { analytics: false, email: false, socials: [], swaps: false, onramp: false, send: false, receive: false },
  themeMode: 'dark',
  themeVariables: {
    // our own font: without it AppKit fetches eight files, and each one lays the whole page out again
    '--w3m-font-family': "'Instrument Sans Variable', system-ui, sans-serif",
    '--w3m-accent': '#c67f3a',
    '--w3m-color-mix': '#0f1b22',
    '--w3m-color-mix-strength': 35,
    '--w3m-border-radius-master': '1px',
  },
});

export default function WalletProvider({ children, cookie }) {
  const [client] = useState(() => new QueryClient());
  return (
    <WagmiProvider config={wagmiConfig} initialState={cookieToInitialState(wagmiConfig, cookie)}>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </WagmiProvider>
  );
}
