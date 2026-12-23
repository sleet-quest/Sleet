'use client';
import { useCallback, useEffect, useState } from 'react';
import { createSiweMessage } from 'viem/siwe';
import { useAccount, useSignMessage } from 'wagmi';
import { chain } from './config';

const call = async (path, method = 'GET', body) => {
  const res = await fetch(path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({ error: 'server_error' }));
  if (!res.ok) throw new Error(data.error || 'server_error');
  return data;
};

/**
 * Connecting a wallet shows an address. Signing in proves it.
 * `address` is set only when the server session matches the connected wallet.
 */
export function useSession() {
  const { address: wallet, chainId } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const [session, setSession] = useState(undefined); // undefined while loading
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    call('/api/auth/session').then((d) => live && setSession(d.address), () => live && setSession(null));
    return () => { live = false; };
  }, []);

  const signIn = useCallback(async () => {
    if (!wallet) throw new Error('no_wallet');
    if (chainId !== chain.id) throw new Error('wrong_chain');
    setBusy(true);
    try {
      const { nonce } = await call('/api/auth/nonce', 'POST');
      const message = createSiweMessage({
        address: wallet,
        chainId: chain.id,
        domain: window.location.host,
        uri: window.location.origin,
        version: '1',
        nonce,
        issuedAt: new Date(),
        statement: 'Sign in to Sleet. This does not move funds or give any permission.',
      });
      const signature = await signMessageAsync({ message });
      const { address } = await call('/api/auth/verify', 'POST', { message, signature });
      setSession(address);
      return address;
    } finally {
      setBusy(false);
    }
  }, [wallet, chainId, signMessageAsync]);

  const signOut = useCallback(async () => {
    await call('/api/auth/session', 'DELETE');
    setSession(null);
  }, []);

  const matches = session && wallet && session === wallet.toLowerCase();
  return { address: matches ? session : null, loading: session === undefined, busy, signIn, signOut };
}
