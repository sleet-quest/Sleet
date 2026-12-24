'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { useAppKitAccount } from '@reown/appkit/react';
import { useAccount } from 'wagmi';
import { chain } from '../lib/wallet/config';
import { useSwitch } from '../lib/wallet/use-switch';
import WalletButton from './WalletButton';
import s from './SiteHeader.module.css';

const LINGER = 180; // the same as the other menus of the header
const LOGO = '/chains/robinhood.svg';

/** The chain, and a small menu about it. It opens and closes like the menus in SiteHeader. */
function Chain() {
  const id = useId();
  const box = useRef(null);
  const linger = useRef(0);
  const [open, setOpen] = useState(null); // by 'press' or 'hover'

  useEffect(() => {
    if (!open) return undefined;
    const outside = (e) => { if (!box.current.contains(e.target)) setOpen(null); };
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (box.current.contains(document.activeElement)) box.current.querySelector('button').focus();
      setOpen(null);
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  useEffect(() => () => clearTimeout(linger.current), []);

  const enter = (e) => {
    if (e.pointerType !== 'mouse') return;
    clearTimeout(linger.current);
    if (!open) setOpen('hover');
  };
  const leave = (e) => {
    if (e.pointerType !== 'mouse') return;
    clearTimeout(linger.current);
    linger.current = setTimeout(() => setOpen((now) => (now === 'hover' ? null : now)), LINGER);
  };
  const keys = (e) => {
    const onLink = e.target.tagName === 'A';
    if (e.key === 'ArrowDown' && !onLink) {
      e.preventDefault();
      setOpen('press');
      requestAnimationFrame(() => box.current?.querySelector('a').focus()); // once it shows
    } else if (e.key === 'ArrowUp' && onLink) {
      e.preventDefault();
      box.current.querySelector('button').focus();
    }
  };

  return (
    <div
      ref={box} className={s.chain} onPointerEnter={enter} onPointerLeave={leave} onKeyDown={keys}
      onBlur={(e) => { if (open && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(null); }}
    >
      <button type="button" className={s.item} aria-expanded={Boolean(open)} aria-controls={id} onClick={() => setOpen(open === 'press' ? null : 'press')}>
        <img src={LOGO} alt="" width="24" height="24" /><span className={s.chainName}>{chain.name}</span>
        <svg viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" /></svg>
      </button>
      <div id={id} className={s.drop} hidden={!open}>
        <p className={s.on}>
          <img src={LOGO} alt="" width="32" height="32" />
          <b>{chain.name}</b>
          <span><svg viewBox="0 0 12 10" aria-hidden="true"><path d="M1 5l3.5 3.5L11 1" /></svg>Connected</span>
        </p>
        <p className={s.about}>Sleet runs on this chain only.</p>
        <a href={chain.blockExplorers.default.url} target="_blank" rel="noreferrer" onClick={() => setOpen(null)}>Open the chain’s explorer</a>
      </div>
    </div>
  );
}

function Wrong({ className }) {
  const { toChain, said } = useSwitch();
  return (
    <div className={s.wrong}>
      <b>Wrong network</b>
      <button type="button" className={className} onClick={toChain}>Switch to {chain.name}</button>
      <p role="status" className={said ? s.said : undefined}>{said}</p>
    </div>
  );
}

/** The wallet's place in the header: connect; or the chain and the account; or how to get to the right chain. */
export default function HeaderWallet({ className }) {
  const { isConnected } = useAppKitAccount();
  const { chainId } = useAccount();
  if (isConnected && chainId !== chain.id) return <Wrong className={className} />;
  return <>{isConnected && <Chain />}<WalletButton className={className} /></>;
}
