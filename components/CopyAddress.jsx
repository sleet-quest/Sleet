'use client';
import { useEffect, useState } from 'react';

/** Copies an address and says so. `name` tells a screen reader which one. */
export default function CopyAddress({ address, name, className }) {
  const [said, setSaid] = useState('Copy');
  useEffect(() => {
    if (said === 'Copy') return undefined;
    const id = setTimeout(() => setSaid('Copy'), 2000);
    return () => clearTimeout(id);
  }, [said]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      setSaid('Copied');
    } catch {
      setSaid('Could not copy');
    }
  };
  return <button type="button" className={className} onClick={copy} aria-label={`${said} ${name} address`}><span aria-live="polite">{said}</span></button>;
}
