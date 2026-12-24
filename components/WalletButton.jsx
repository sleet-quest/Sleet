'use client';
import { useAppKit, useAppKitAccount } from '@reown/appkit/react';
import { useAccount } from 'wagmi';
import { chain } from '../lib/wallet/config';
import { useSwitch } from '../lib/wallet/use-switch';

/** Connect, switch or account: the one step that is next. The header shows more, in HeaderWallet. */
export default function WalletButton({ className }) {
  const { open } = useAppKit();
  const { address, isConnected } = useAppKitAccount();
  const { chainId } = useAccount();
  const { toChain, said } = useSwitch();

  if (!isConnected) {
    return <button type="button" className={className} onClick={() => open()}>Connect wallet</button>;
  }
  if (chainId !== chain.id) {
    return (
      <>
        <button type="button" className={className} onClick={toChain}>Switch to Robinhood Chain</button>
        <span role="status">{said}</span>
      </>
    );
  }
  return (
    <button type="button" className={className} onClick={() => open({ view: 'Account' })}>
      {address.slice(0, 6)}…{address.slice(-4)}
    </button>
  );
}
