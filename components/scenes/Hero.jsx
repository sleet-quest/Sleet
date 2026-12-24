'use client';
import { useRef } from 'react';
import { useScene } from '../../lib/use-scene';
import Rise from '../Rise';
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
    draw(progress, { top, bottom, vh, calm }) {
      const f = fall.current;
      f.open = progress;
      f.away = calm ? top : Math.min(0, bottom - vh); // the mark leaves with the hero
      f.gone = bottom < 0;
    },
  });

  return (
    <section ref={root} className={s.track}>
      <div className={s.stage}>
        <div className={s.copy}>
          <Rise as="h1" first className={s.title} lines={['When the market', 'freezes, so does', 'your agent.']} />
          <Rise as="p" first delay={270} className={s.lead}>
            Sleet gives an AI agent a spending limit on Robinhood Chain. When New York shuts, the limit
            shrinks on its own. You hold the keys the whole time.
          </Rise>
          <Rise first delay={360}>
            <div className={s.actions}>
              <a href="/app" className={s.open} data-snow="9">Open a vault</a>
              <a href="#how" className={s.how}>See how it works</a>
            </div>
          </Rise>
        </div>
        <div ref={slot} className={s.crystal} />
        <Readout token={token} />
      </div>
    </section>
  );
}
