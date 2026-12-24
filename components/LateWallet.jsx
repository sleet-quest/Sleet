'use client';
import { lazy, Suspense, useEffect, useState } from 'react';

// The wallet libraries are the heaviest code on the site, and most visitors of the front page or an error page never connect.
// So they load when somebody reaches for the button, or at once for a visitor who connected before.
const load = () => import('./LateWalletLive');
const Live = lazy(load);

export default function LateWallet({ className }) {
  const [state, setState] = useState('off'); // off, on, or open: on, with the wallet list opened
  useEffect(() => {
    // wagmi keeps this cookie while a wallet is connected
    if (!document.cookie.includes('wagmi.recentConnectorId')) return;
    const id = setTimeout(() => setState('on'), 0);
    return () => clearTimeout(id);
  }, []);
  const warm = () => { load().catch(() => {}); };
  const button = (
    <button type="button" className={className} onPointerEnter={warm} onFocus={warm} onClick={() => setState('open')} aria-busy={state === 'open'}>
      {state === 'open' ? 'Opening wallets' : 'Connect wallet'}
    </button>
  );
  if (state === 'off') return button;
  return <Suspense fallback={button}><Live className={className} open={state === 'open'} /></Suspense>;
}
