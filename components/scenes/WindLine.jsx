'use client';
import { useEffect, useRef, useState } from 'react';
import { clamp } from '../../lib/motion';
import { newYork, timeWords } from '../../lib/market/words';
import { useScene } from '../../lib/use-scene';
import s from './WindLine.module.css';

const DRIFT = 40; // px/s
const CARRY = 0.35; // share of the scroll speed the wind takes on
const REFRESH = 20_000;

const clockWords = (seconds) => timeWords(newYork(seconds).minutes);
const signed = (change) => (change.startsWith('-') ? `−${change.slice(1)}%` : `+${change}%`);

/** null while loading, then { at, bell, prices }; an empty list means not available. */
function usePrices(section) {
  const [data, setData] = useState(null);
  useEffect(() => {
    let gone = false;
    let id = 0;
    let seen = false;
    const load = async () => {
      id = setTimeout(load, REFRESH);
      if (document.hidden) return;
      let next = { at: null, bell: null, prices: [] };
      try {
        const reply = await fetch('/api/prices', { signal: AbortSignal.timeout(12_000) });
        if (reply.ok) next = await reply.json();
      } catch {
        // shown as not available
      }
      if (!gone) setData(next);
    };
    // no requests while the line is far off screen
    const watch = new IntersectionObserver(([e]) => {
      if (e.isIntersecting === seen) return;
      seen = e.isIntersecting;
      clearTimeout(id);
      if (seen) load();
    }, { rootMargin: '100% 0px' });
    watch.observe(section.current);
    return () => {
      gone = true;
      clearTimeout(id);
      watch.disconnect();
    };
  }, [section]);
  return data;
}

function Prices({ prices, hidden }) {
  return (
    <ul className={s.prices} aria-hidden={hidden}>
      {prices.map(({ symbol, price, change }) => (
        <li key={symbol}>
          <b>{symbol}</b> <span className={s.number}>{price}</span>
          {change !== null && <> <span className={s.change}>{signed(change)} <small>since the bell</small></span></>}
        </li>
      ))}
    </ul>
  );
}

export default function WindLine() {
  const root = useRef(null);
  const line = useRef(null);
  const track = useRef(null);
  const wind = useRef({ x: 0, speed: 0, way: 1, width: 0, held: false });
  const data = usePrices(root);

  useScene(root, {
    read() {
      wind.current.width = track.current?.firstElementChild?.offsetWidth ?? 0;
    },
    draw(_, { dt, moved, calm }) {
      const w = wind.current;
      if (!track.current) return;
      if (calm) {
        track.current.style.transform = '';
        return;
      }
      const speed = clamp(moved / dt, -6000, 6000);
      w.speed += (speed - w.speed) * Math.min(1, dt * 7);
      if (Math.abs(moved) > 0.5) w.way = Math.sign(moved);
      line.current.style.setProperty('--way', w.way);
      if (w.held || !w.width) return;
      w.x += w.way * (DRIFT + Math.abs(w.speed) * CARRY) * dt;
      w.x = ((w.x % w.width) + w.width) % w.width;
      track.current.style.transform = `translate3d(${(-w.x).toFixed(1)}px, 0, 0)`;
    },
  });

  const hold = (held) => () => { wind.current.held = held; };
  const ready = data && data.prices.length > 0;
  const missing = ready && data.prices.some((p) => p.change === null);

  return (
    <section ref={root} className={s.scene}>
      <h2 className={s.title}>
        <span>Prices move all night.</span>
        <span>New York does not.</span>
      </h2>
      <div
        ref={line}
        className={s.line}
        role="group"
        aria-label="Live prices. The line stops while it has focus."
        tabIndex={ready ? 0 : undefined}
        onPointerEnter={hold(true)}
        onPointerLeave={hold(false)}
        onFocus={hold(true)}
        onBlur={hold(false)}
      >
        {ready ? (
          <div ref={track} className={s.track} data-gust>
            {[0, 1, 2].map((copy) => <Prices key={copy} prices={data.prices} hidden={copy > 0 || undefined} />)}
          </div>
        ) : (
          <p className={s.wait}>{data ? 'Prices are not available right now' : 'Reading prices'}</p>
        )}
      </div>
      <p className={s.source}>
        Source: Hyperliquid stock perps{ready && `, read at ${clockWords(data.at / 1000)} New York time`}.
        {ready && data.bell && ` The bell was ${newYork(data.bell).weekday} at ${clockWords(data.bell)}.`}
        {missing && !data.bell && ' Changes appear after the first closing bell on our calendar.'}
        {missing && data.bell && ' Where no change is shown, the price at the bell could not be read.'}
      </p>
      <noscript><p className={s.source}>Live prices need JavaScript.</p></noscript>
    </section>
  );
}
