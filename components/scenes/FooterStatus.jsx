'use client';
import { useEffect, useRef, useState } from 'react';
import { lagWords, statusWords } from '../../lib/city-words';
import { useNow } from '../../lib/use-now';
import SnowSwitch from '../SnowSwitch';
import s from './Footer.module.css';

/** New York, the next bell, and how old our copy of the chain is. It asks once, when the footer comes near. */
export default function FooterStatus() {
  const now = useNow();
  const box = useRef(null);
  const [lag, setLag] = useState('being read');
  useEffect(() => {
    const watch = new IntersectionObserver(async ([e]) => {
      if (!e.isIntersecting) return;
      watch.disconnect();
      try {
        const reply = await fetch('/api/status', { signal: AbortSignal.timeout(5_000) });
        if (!reply.ok) throw new Error('bad reply');
        setLag(lagWords(await reply.json()) ?? 'not available');
      } catch {
        setLag('not available');
      }
    }, { rootMargin: '200px 0px' });
    watch.observe(box.current);
    return () => watch.disconnect();
  }, []);
  const words = now === null ? null : statusWords(now);
  return (
    <>
    <noscript><p className={s.off}>The state of the market and of this site’s copy of the chain need JavaScript.</p></noscript>
    <div ref={box} className={s.status}>
    <dl>
      <div><dt>New York:</dt> <dd>{words?.market ?? '--'}</dd></div>
      <div><dt>Next bell:</dt> <dd>{words?.next ?? '--'}</dd></div>
      <div><dt>This site’s copy:</dt> <dd>{lag}</dd></div>
    </dl>
    <SnowSwitch />
    </div>
    </>
  );
}
