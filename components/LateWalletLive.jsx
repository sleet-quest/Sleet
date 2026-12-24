'use client';
import { useEffect, useRef } from 'react';
import { useAppKit } from '@reown/appkit/react';
import WalletButton from './WalletButton';
import WalletProvider from './WalletProvider';

/** Finishes the press that loaded this file, and leaves the focus where it was. */
function Button({ className, open }) {
  const { open: show } = useAppKit();
  const box = useRef(null);
  const done = useRef(false);
  useEffect(() => {
    if (!open || done.current) return;
    done.current = true;
    box.current.querySelector('button')?.focus();
    show();
  }, [open, show]);
  return <span ref={box} style={{ display: 'contents' }}><WalletButton className={className} /></span>;
}

export default function LateWalletLive(props) {
  return <WalletProvider cookie={document.cookie}><Button {...props} /></WalletProvider>;
}
