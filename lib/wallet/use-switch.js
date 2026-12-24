'use client';
import { useState } from 'react';
import { useAccount, useSwitchChain } from 'wagmi';
import { numberToHex } from 'viem';
import { chain } from './config';
import { maybeUnknown, switchWords } from './switch-words';

/** Asks the wallet to go to Robinhood Chain, and to add it if it does not know it. `said` is how that stands, in words. */
export function useSwitch() {
  const { connector } = useAccount();
  const { mutateAsync } = useSwitchChain();
  const [said, setSaid] = useState(null);

  const add = async () => {
    const provider = await connector.getProvider();
    await provider.request({
      method: 'wallet_addEthereumChain',
      params: [{
        chainId: numberToHex(chain.id), chainName: chain.name, nativeCurrency: chain.nativeCurrency,
        rpcUrls: [chain.rpcUrls.default.http[0]], blockExplorerUrls: [chain.blockExplorers.default.url],
      }],
    });
  };
  const toChain = async () => {
    setSaid('Your wallet asks whether it may switch. Answer it there.');
    try {
      await mutateAsync({ chainId: chain.id }).catch((error) => {
        if (!maybeUnknown(error)) throw error;
        return add();
      });
      setSaid(null);
    } catch (error) {
      setSaid(switchWords(error));
    }
  };
  return { toChain, said };
}
