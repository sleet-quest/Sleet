'use client';
import { useRef } from 'react';
import { clamp, lerp, smooth } from '../../lib/motion';
import { AMOUNT, CHECKS, MEMO, shortHash } from '../../lib/storm-example';
import { useScene } from '../../lib/use-scene';
import Rise from '../Rise';
import s from './Storm.module.css';

// Sideways only on a wide, tall enough window with motion allowed; the same words are in Storm.module.css.
const SIDEWAYS = '(min-width: 821px) and (min-height: 680px) and (prefers-reduced-motion: no-preference)';
const WIRE = 72; // px, the height the wire swings in
const sag = (u) => WIRE / 2 + 13 * Math.sin(u * 23) + 5 * Math.sin(u * 51 + 1); // px down at 0 to 1 along it
const wire = `M${Array.from({ length: 241 }, (_, i) => `${(i / 240) * 3000} ${sag(i / 240).toFixed(2)}`).join('L')}`;

// The row rests at each panel and glides to the next one.
const rests = (progress) => {
  const at = Math.min(3, Math.floor(progress * 4));
  return (at + smooth((progress * 4 - at - 0.22) / 0.56)) / 4;
};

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
  const stage = useRef(null);
  const track = useRef(null);
  const bead = useRef(null);
  const stops = useRef([]);
  const ticks = useRef(null);
  const box = useRef({ wide: false, view: 0, long: 1, stops: [], top: 0, height: 0, at: [], tall: 0 });
  const was = useRef({ active: -1, ticked: -1, long: 0 });

  useScene(root, {
    read() {
      const b = box.current;
      b.wide = window.matchMedia(SIDEWAYS).matches;
      if (b.wide) {
        b.view = stage.current.offsetWidth;
        b.long = track.current.offsetWidth;
        b.stops = stops.current.map((el) => ({ x: el.offsetLeft + el.offsetWidth / 2, w: el.offsetWidth }));
        return;
      }
      b.top = track.current.getBoundingClientRect().top;
      b.height = track.current.offsetHeight;
      b.at = stops.current.map((el) => el.offsetTop + 34);
      b.tall = ticks.current.offsetHeight;
    },
    draw(progress, { vh, calm }) {
      const b = box.current;
      const w = was.current;
      let active;
      let checked;
      if (b.wide) {
        const along = rests(progress);
        const x = lerp(b.stops[0].x, b.stops.at(-1).x, along);
        track.current.style.transform = `translate3d(${(-along * (b.long - b.view)).toFixed(1)}px, 0, 0)`;
        bead.current.style.transform = `translate3d(${x.toFixed(1)}px, ${sag(x / b.long).toFixed(1)}px, 0)`;
        const far = b.stops.map((stop) => Math.abs(stop.x - x));
        active = far.indexOf(Math.min(...far));
        const { x: middle, w: width } = b.stops[2];
        checked = (progress - 0.43) / 0.12 + (x > middle + width / 2);
        if (w.long !== b.long) {
          w.long = b.long;
          stops.current.forEach((el, i) => el.style.setProperty('--hang', `${(WIRE - sag(b.stops[i].x / b.long)).toFixed(1)}px`));
        }
      } else {
        const y = calm ? b.height : clamp(vh * 0.55 - b.top, 0, b.height);
        track.current.style.transform = '';
        bead.current.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
        active = b.at.filter((at) => y >= at).length - 1;
        checked = (y - b.at[2]) / b.tall;
      }
      if (active !== w.active) {
        w.active = active;
        stops.current.forEach((el, i) => el.toggleAttribute('data-active', i === active));
      }
      const ticked = Math.floor(clamp(checked) * CHECKS.length);
      if (ticked !== w.ticked) {
        w.ticked = ticked;
        [...ticks.current.children].forEach((el, i) => el.toggleAttribute('data-done', i < ticked));
      }
    },
  });

  return (
    <section ref={root} className={s.scene} id="storm" aria-labelledby="storm-title">
      <div ref={stage} className={s.stage}>
        <div className={s.head}>
          <Rise as="h2" id="storm-title" className={s.title} lines={['One spend through the storm.']} />
          <Rise as="p" className={s.lede} delay={90}><b>Example</b> What happens between an agent asking and the money leaving. Nothing here is real.</Rise>
        </div>
        <Rise className={s.row} delay={180}>
          <div ref={track} className={s.track}>
            <svg className={s.wire} viewBox={`0 0 3000 ${WIRE}`} preserveAspectRatio="none" aria-hidden="true">
              <path d={wire} vectorEffect="non-scaling-stroke" />
            </svg>
            <ol className={s.stops}>
              {PANELS.map(({ title, body }, i) => (
                <li key={title} ref={(el) => { stops.current[i] = el; }} className={s.stop}>
                  <Rise className={s.one}>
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
                  </Rise>
                </li>
              ))}
            </ol>
            <i ref={bead} className={s.bead} aria-hidden="true" />
          </div>
        </Rise>
      </div>
    </section>
  );
}
