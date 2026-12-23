'use client';
import { useAppKit, useAppKitAccount, useAppKitNetwork } from '@reown/appkit/react';
import { chain } from '../lib/wallet/config';

export default function WalletButton({ className }) {
  const { open } = useAppKit();
  const { address, isConnected } = useAppKitAccount();
  const { chainId, switchNetwork } = useAppKitNetwork();

  if (!isConnected) {
    return <button type="button" className={className} onClick={() => open()}>Connect wallet</button>;
  }
  if (Number(chainId) !== chain.id) {
    return <button type="button" className={className} onClick={() => switchNetwork(chain)}>Switch to Robinhood Chain</button>;
  }
  return (
    <button type="button" className={className} onClick={() => open({ view: 'Account' })}>
      {address.slice(0, 6)}…{address.slice(-4)}
    </button>
  );
}
