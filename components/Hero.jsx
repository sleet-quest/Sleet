'use client';
import { useEffect, useRef } from 'react';
import Crystal from './Crystal';
import WalletButton from './WalletButton';
import s from './Hero.module.css';

export default function Hero() {
  const root = useRef(null);
  const progress = useRef(0);

  useEffect(() => {
    const onScroll = () => {
      const r = root.current.getBoundingClientRect();
      progress.current = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - window.innerHeight)));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <main>
      <section ref={root} className={s.track}>
        <div className={s.stage}>
          <header className={s.bar}>
            <a href="/" className={s.brand}><img src="/sleet-logo.png" alt="" width="22" height="34" />Sleet</a>
            <WalletButton className={s.wallet} />
          </header>
          <div className={s.copy}>
            <h1 className={s.title}>
              <span>When the market</span>
              <span className={s.froze}>freezes,</span>
              <span>so does your agent.</span>
            </h1>
            <p className={s.lead}>
              Sleet gives an AI agent a spending limit on Robinhood Chain. When New York shuts, the limit
              shrinks on its own. You hold the keys the whole time.
            </p>
            <a href="/app" className={s.cta} data-snow="9">Open a vault</a>
          </div>
          <Crystal progress={progress} className={s.crystal} />
        </div>
      </section>
      <section className={s.next} data-ground="snowfield">
        <div className={s.card} data-snow="24"><h2>Snow settles here</h2><p>This panel only shows the ground change and a bank of settled snow. Replace it with scene 2.</p></div>
      </section>
    </main>
  );
}
