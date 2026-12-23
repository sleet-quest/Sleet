'use client';
import { useRef } from 'react';
import { useScene } from '../../lib/use-scene';
import WalletButton from '../WalletButton';
import { useFall } from './CrystalLayer';
import Readout from './Readout';
import s from './Hero.module.css';

export default function Hero({ token }) {
  const root = useRef(null);
  const slot = useRef(null);
  const fall = useFall();

  useScene(root, {
    read() {
      const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = slot.current;
      const at = fall.current.slot;
      at.x = offsetLeft + offsetWidth / 2;
      at.y = offsetTop + offsetHeight / 2;
      at.unit = Math.min(offsetHeight * 0.4165, offsetWidth * 0.55);
    },
    draw(progress, { bottom, vh }) {
      fall.current.open = progress;
      fall.current.left = Math.min(1, Math.max(0, (vh - bottom) / (vh * 0.25)));
    },
  });

  return (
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
        <div ref={slot} className={s.crystal} />
        <Readout token={token} />
      </div>
    </section>
  );
}
