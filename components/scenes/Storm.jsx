'use client';
import { useEffect, useRef } from 'react';
import { clamp, lerp } from '../../lib/motion';
import { phaseAt } from '../../lib/market/clock';
import { AMOUNT, CHECKS, MEMO, shortHash } from '../../lib/storm-example';
import { useScene } from '../../lib/use-scene';
import { useSnow } from '../Snow';
import s from './Storm.module.css';

// Sideways only on a wide window with motion allowed; the same words are in Storm.module.css.
const SIDEWAYS = '(min-width: 821px) and (prefers-reduced-motion: no-preference)';
const LENGTH = 370; // vw, the whole wire
const STOPS = [88, 146, 204, 262, 320]; // vw along it
const height = (x) => 29 + 5 * Math.sin(x / 26) + 2.4 * Math.sin(x / 11 + 1); // svh from the top
const FROM = 25;
const TO = 330;
const TICKS = 22; // vw the bead travels while the checks tick through

const wire = `M${Array.from({ length: LENGTH / 2 + 1 }, (_, i) => `${i * 2} ${height(i * 2).toFixed(2)}`).join('L')}`;
const place = (i) => ({ '--x': `${STOPS[i]}vw`, '--y': `${height(STOPS[i]).toFixed(2)}svh` });

const Data = ({ rows }) => (
  <dl className={s.data}>
    {rows.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
  </dl>
);

const memo = shortHash(MEMO);
const PANELS = [
  {
    title: 'Agent asks',
    body: (<><p>It wants to pay 0.004 ETH to 0x51…c2, and calls the vault with its own key.</p>
      <Data rows={[['asset', 'ETH'], ['to', '0x51…c2'], ['amount', '0.004'], ['memo', memo]]} /></>),
  },
  {
    title: 'The clock answers',
    body: (<><p>Frost, half the limit is left. It is 8:15 pm in New York and the owner keeps 50% overnight.</p>
      <Data rows={[['phase()', '1, frost'], ['one spend', '0.010 → 0.005 ETH'], ['one day', '0.020 → 0.010 ETH']]} /></>),
  },
  { title: 'The rules check it', body: null },
  {
    title: 'The vault pays',
    body: (<><p>0.004 ETH leaves the vault in the same transaction, and the event is there for anyone to read on Blockscout.</p>
      <Data rows={[['event', 'Spent'], ['agent', '0xa9…17'], ['asset', '0x00…00'], ['to', '0x51…c2'], ['amount', String(AMOUNT)], ['phase', '1'], ['memo', memo]]} /></>),
  },
  {
    title: 'It stays on record',
    body: (<><p>The memo is the hash of the agent’s flake, the call it logged before it paid. One leads to the other.</p>
      <Data rows={[['event', 'Flake'], ['symbol', 'NVDA'], ['weight', '25%'], ['price seen', '136.22'], ['pack', memo]]} /></>),
  },
];

export default function Storm() {
  const root = useRef(null);
  const track = useRef(null);
  const bead = useRef(null);
  const stops = useRef([]);
  const ticks = useRef(null);
  const box = useRef({ wide: false, vw: 0, top: 0, height: 0, at: [], tall: 0 });
  const was = useRef({ storm: false, lit: -1, ticked: -1 });
  const snow = useSnow();

  useScene(root, {
    read() {
      const b = box.current;
      b.wide = window.matchMedia(SIDEWAYS).matches;
      b.vw = root.current.clientWidth / 100;
      if (b.wide) return;
      b.top = track.current.getBoundingClientRect().top;
      b.height = track.current.offsetHeight;
      b.at = stops.current.map((el) => el.offsetTop + 34);
      b.tall = ticks.current.offsetHeight;
    },
    draw(progress, { top, bottom, vh, calm }) {
      const b = box.current;
      const w = was.current;
      const storm = top < vh * 0.5 && bottom > vh * 0.5;
      if (storm !== w.storm) {
        w.storm = storm;
        snow.current?.setWeather(storm ? 'deep' : phaseAt(Math.floor(Date.now() / 1000)).name);
      }

      let lit;
      let checked;
      if (b.wide) {
        const x = lerp(FROM, TO, progress);
        track.current.style.transform = `translate3d(${(-progress * (LENGTH - 100) * b.vw).toFixed(1)}px, 0, 0)`;
        bead.current.style.transform = `translate3d(${(x * b.vw).toFixed(1)}px, ${((height(x) * vh) / 100).toFixed(1)}px, 0)`;
        lit = STOPS.filter((stop) => x >= stop).length;
        checked = (x - STOPS[2]) / TICKS;
      } else {
        const y = calm ? b.height : clamp(vh * 0.55 - b.top, 0, b.height);
        track.current.style.transform = '';
        bead.current.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
        lit = b.at.filter((at) => y >= at).length;
        checked = (y - b.at[2]) / b.tall;
      }
      if (lit !== w.lit) {
        w.lit = lit;
        stops.current.forEach((el, i) => el.toggleAttribute('data-lit', i < lit));
      }
      const ticked = Math.floor(clamp(checked) * CHECKS.length);
      if (ticked !== w.ticked) {
        w.ticked = ticked;
        [...ticks.current.children].forEach((el, i) => el.toggleAttribute('data-done', i < ticked));
      }
    },
  });

  // leaving the page in the middle of the storm must not leave the storm behind
  useEffect(() => () => {
    if (was.current.storm) snow.current?.setWeather(phaseAt(Math.floor(Date.now() / 1000)).name);
    was.current.storm = false;
  }, [snow]);

  return (
    <section ref={root} className={s.scene} aria-labelledby="storm">
      <div className={s.stage}>
        <p className={s.example}><b>Example</b> No vault, agent or payment here is real.</p>
        <div ref={track} className={s.track}>
          <svg className={s.wire} viewBox={`0 0 ${LENGTH} 100`} preserveAspectRatio="none" aria-hidden="true">
            <path d={wire} vectorEffect="non-scaling-stroke" />
          </svg>
          <h2 id="storm" className={s.title}><span>One spend</span> <span>through the storm.</span></h2>
          <ol className={s.stops}>
            {PANELS.map(({ title, body }, i) => (
              <li key={title} ref={(el) => { stops.current[i] = el; }} className={s.stop} style={place(i)}>
                <div className={s.panel} data-snow="16">
                  <h3>{title}</h3>
                  {body ?? (
                    <>
                      <p>Ten questions, always in this order. The first no ends it and nothing is paid.</p>
                      <ol ref={ticks} className={s.checks}>
                        {CHECKS.map((text) => (
                          <li key={text}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 8.5l4 4 8-9" /></svg>{text}</li>
                        ))}
                      </ol>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ol>
          <i ref={bead} className={s.bead} aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}
