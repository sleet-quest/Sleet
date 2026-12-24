'use client';
import { useRef, useState } from 'react';
import { clamp, follow } from '../../lib/motion';
import { marketWords, newYork, timeWords, WEATHER_WORDS } from '../../lib/market/words';
import { freeze } from '../../lib/pond';
import { useNow } from '../../lib/use-now';
import { HEAD, useScene } from '../../lib/use-scene';
import Rise from '../Rise';
import s from './FrozenClock.module.css';

// The example policy. Shares are in basis points, as in the contract.
const LIMIT = 20_000_000_000_000_000n; // 0.02 ETH in wei
const SHARE = { thaw: 10_000n, frost: 5_000n, deep: 0n };
const TICK = 100_000_000_000_000n; // 0.0001 ETH, the last digit shown
const ticks = (name) => Number((LIMIT * SHARE[name]) / 10_000n / TICK);
const eth = (n) => `${Math.floor(n / 10_000)}.${String(n % 10_000).padStart(4, '0')}`;

const C = 340; // centre of the drawing, which is 680 units wide
const POND = 238;
const RING = 251;
const CLEAR = [182, 104]; // no ice lines in this oval, so the number stays readable
const BANDS = 16;
const HOLD = 0.05; // progress at each end where the hand rests
const MINUTES = 1440;

const degrees = (minutes) => ((minutes - 720) / MINUTES) * 360; // noon at the top
const point = (deg, r) => [C + Math.sin((deg * Math.PI) / 180) * r, C - Math.cos((deg * Math.PI) / 180) * r].map((v) => Math.round(v * 10) / 10);
const arc = (from, to) => `M${point(from, RING).join(' ')}A${RING} ${RING} 0 ${to - from > 180 ? 1 : 0} 1 ${point(to, RING).join(' ')}`;

// a tick every 15 minutes, longer on the hour and at the quarters of the day
const TICKS = [0, 1, 2].map((size) => Array.from({ length: 96 }, (_, i) => {
  if ((i % 24 === 0 ? 2 : i % 4 === 0 ? 1 : 0) !== size) return '';
  return `M${point(degrees(i * 15), 270).join(' ')}L${point(degrees(i * 15), [276, 281, 288][size]).join(' ')}`;
}).join(''));

const plates = freeze({ c: C, r: POND, clear: CLEAR, from: degrees(960), bands: BANDS });

/** The real time in New York. On its own, so its tick does not redraw the whole pond every second. */
function NowMark() {
  const now = useNow();
  if (now === null) return null;
  const at = newYork(now).minutes;
  return (
    <g transform={`rotate(${degrees(at)} ${C} ${C})`} className={s.now}>
      <path d={`M${C} 74l-9 -17h18z`} />
      <title>{`Now: ${timeWords(at)} in New York`}</title>
    </g>
  );
}

function reason({ name, lastClose, nextBell }) {
  if (name === 'thaw') return 'New York is open, so the whole limit is available.';
  if (name === 'frost') return `New York shut at ${timeWords(newYork(lastClose).minutes)}. This example keeps half overnight.`;
  return `New York is shut until ${newYork(nextBell).weekday}. This example keeps nothing at weekends.`;
}

/** `day` is a real trading day { open, close, end }; `weekend` is the bell time of a shut Saturday. */
export default function FrozenClock({ day, weekend }) {
  const root = useRef(null);
  const dial = useRef(null);
  const hand = useRef(null);
  const turn = useRef(null);
  const ice = useRef(null);
  const number = useRef(null);
  const time = useRef(null);
  const phase = useRef(null);
  const why = useRef(null);
  const [off, setOff] = useState(false);

  const first = newYork(day.open).minutes;
  const closing = degrees(first + (day.close - day.open) / 60);
  const start = off ? weekend : day.open;
  const last = useRef(null);
  last.current ??= {
    minute: 0, // minutes after the first bell
    held: null, // set while the hand is not following the scroll
    from: 0, // scroll progress when the hand was taken
    drag: false,
    lag: 0,
    shown: { x: ticks('thaw'), v: 0 },
    grow: { x: 0, v: 0 },
    crack: { x: 0, v: 0 },
    wrote: {},
    bands: [],
  };

  const write = (key, value, put) => {
    const { wrote } = last.current;
    if (wrote[key] === value) return;
    wrote[key] = value;
    put(value);
  };

  useScene(root, {
    draw(progress, { dt, fresh, calm }) {
      const q = last.current;
      const scrolled = clamp((progress - HOLD) / (0.88 - HOLD)) * MINUTES;
      if (q.held !== null && !q.drag && Math.abs(progress - q.from) > 0.003) {
        q.lag = q.held - scrolled; // the scroll takes the hand back, without a jump
        q.held = null;
      }
      q.lag *= Math.exp(-dt * 8);
      const m = q.held ?? clamp(scrolled + q.lag, 0, MINUTES);
      q.minute = m;
      const minute = Math.round(m);
      const state = marketWords(start + minute * 60);
      const { name } = state;

      // the ice: spreads after the closing bell, breaks at the opening one
      const night = day.end - day.close;
      const broken = name === 'thaw' && minute > (day.close - day.open) / 60;
      const grown = name === 'frost' ? clamp((start + m * 60 - state.lastClose) / (night * 0.6)) : Number(name === 'deep' || broken);
      const jump = fresh || calm;
      const move = (spring, to, trail) => {
        if (jump) Object.assign(spring, { x: to, v: 0 });
        else follow(spring, to, trail, dt);
        return spring.x;
      };
      const grow = move(q.grow, grown, 0.2) * (BANDS + 1);
      const crack = move(q.crack, Number(broken), 0.5);
      const shown = Math.round(move(q.shown, ticks(name), 0.3));

      write('hand', degrees(first + m).toFixed(2), (v) => { turn.current.style.transform = `rotate(${v}deg)`; });
      write('ice', `${grow.toFixed(2)} ${crack.toFixed(3)}`, () => {
        [...ice.current.children].forEach((plate, i) => {
          const { away, spin } = plates[i];
          const d = crack * 46;
          plate.style.transform = `translate(${(away[0] * d).toFixed(1)}px, ${(away[1] * d).toFixed(1)}px) rotate(${(spin * crack).toFixed(2)}deg)`;
          plate.style.opacity = (1 - crack ** 2).toFixed(3);
          const [sheen, edge, ...bands] = plate.children;
          sheen.style.opacity = (clamp(grow / BANDS) * 0.16).toFixed(3);
          edge.style.opacity = clamp(crack * 12).toFixed(3);
          bands.forEach((band, k) => {
            const shown = clamp(grow - k).toFixed(2);
            if (q.bands[i * BANDS + k] === shown) return; // only one or two bands move at a time
            q.bands[i * BANDS + k] = shown;
            band.style.opacity = shown;
          });
        });
      });
      write('number', eth(shown), (v) => { number.current.textContent = v; });
      write('time', timeWords((first + minute) % MINUTES), (v) => { time.current.textContent = v; });
      write('phase', WEATHER_WORDS[name], (v) => { phase.current.textContent = v; });
      write('why', `${name} ${start}`, () => { why.current.textContent = reason(state); });
      write('value', minute, (v) => hand.current.setAttribute('aria-valuenow', v));
      write('words', `${timeWords((first + minute) % MINUTES)}, ${WEATHER_WORDS[name]}, limit ${eth(ticks(name))} ETH`,
        (v) => hand.current.setAttribute('aria-valuetext', v));
    },
  });

  const progressNow = () => {
    const { top, height } = root.current.getBoundingClientRect();
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : clamp((HEAD - top) / (height - window.innerHeight + HEAD));
  };
  const take = (minutes) => {
    const q = last.current;
    q.held = clamp(minutes, 0, MINUTES);
    q.from = progressNow();
  };
  const angleAt = (e) => {
    const { left, top, width, height } = dial.current.getBoundingClientRect();
    return (Math.atan2(e.clientX - left - width / 2, top + height / 2 - e.clientY) / (2 * Math.PI)) * MINUTES;
  };
  const grab = (e) => {
    if (e.button) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const q = last.current;
    q.drag = true;
    q.angle = angleAt(e);
    take(q.minute);
  };
  const drag = (e) => {
    const q = last.current;
    if (!q.drag) return;
    const angle = angleAt(e);
    let turn = angle - q.angle;
    if (turn > MINUTES / 2) turn -= MINUTES;
    if (turn < -MINUTES / 2) turn += MINUTES;
    q.angle = angle;
    take(q.held + turn);
  };
  const release = () => {
    const q = last.current;
    if (!q.drag) return;
    q.drag = false;
    q.from = progressNow();
  };
  const onKey = (e) => {
    const steps = { ArrowRight: 15, ArrowUp: 15, ArrowLeft: -15, ArrowDown: -15, PageUp: 60, PageDown: -60, Home: -MINUTES, End: MINUTES };
    const step = steps[e.key];
    if (!step) return;
    e.preventDefault();
    take(Math.round((last.current.held ?? last.current.minute) / 15) * 15 + step);
  };

  const opening = marketWords(day.open);

  return (
    <section ref={root} className={s.track} data-ground="snowfield">
      <div className={s.stage}>
        {/* One drawing in five sheets, so a turning hand does not make the browser draw the ice again. */}
        <div ref={dial} className={s.dial} role="group" aria-label="A 24 hour clock in New York time, drawn as a frozen pond">
          <svg className={s.sheet} viewBox="0 0 680 680">
            <circle cx={C} cy={C} r="264" className={s.shore} />
            <circle cx={C} cy={C} r={POND} className={s.water} />
          </svg>
          <svg className={s.sheet} viewBox="0 0 680 680">
            <defs><clipPath id="pond"><circle cx={C} cy={C} r={POND} /></clipPath></defs>
            <g ref={ice} clipPath="url(#pond)" className={s.ice}>
              {plates.map((plate, i) => (
                <g key={i} style={{ transformOrigin: `${C}px ${C}px` }}>
                  <path d={plate.edge} className={s.sheen} style={{ opacity: 0 }} />
                  <path d={plate.edge} className={s.edge} style={{ opacity: 0 }} />
                  {plate.bands.map((d, k) => <path key={k} d={d || undefined} style={{ opacity: 0 }} />)}
                </g>
              ))}
            </g>
          </svg>
          <svg className={s.sheet} viewBox="0 0 680 680">
            <g className={s.arcs} data-off={off || undefined}>
              <path d={arc(degrees(first), closing)} className={s.thaw} />
              <path d={arc(closing, degrees(first + MINUTES))} className={s.frost} />
              <circle cx={C} cy={C} r={RING} className={s.deep} />
            </g>
            {[0, 1, 2].map((size) => <path key={size} d={TICKS[size]} className={s.tick} style={{ strokeWidth: [0.8, 1.4, 2.4][size] }} />)}
            <g className={s.hours}>
              <text x={C} y="38">noon</text>
              <text x="636" y={C + 6} textAnchor="start">6 pm</text>
              <text x={C} y="662">midnight</text>
              <text x="44" y={C + 6} textAnchor="end">6 am</text>
            </g>
            <NowMark />
            <text x={C} y="262" className={s.example}>Example</text>
            <text x={C} y="420" className={s.unit}>ETH a day</text>
          </svg>
          <svg className={s.top} viewBox="0 0 680 680">
            <text ref={number} x={C} y="372" className={s.number}>{eth(ticks('thaw'))}</text>
          </svg>
          <svg ref={turn} className={s.top} viewBox="0 0 680 680" style={{ transform: `rotate(${degrees(first)}deg)` }}>
            <g
              ref={hand}
              role="slider"
              tabIndex={0}
              aria-label="Time in New York"
              aria-valuemin={0}
              aria-valuemax={MINUTES}
              aria-valuenow={0}
              aria-valuetext={`${timeWords(first)}, ${opening.weather}, limit ${eth(ticks(opening.name))} ETH`}
              className={s.hand}
              onPointerDown={grab}
              onPointerMove={drag}
              onPointerUp={release}
              onPointerCancel={release}
              onLostPointerCapture={release}
              onKeyDown={onKey}
            >
              <circle cx={C} cy={C - RING} r="46" className={s.reach} />
              <line x1={C} y1={C - RING} x2={C} y2={C - CLEAR[0] - 14} />
              <circle cx={C} cy={C - RING} r="24" className={s.focus} />
              <circle cx={C} cy={C - RING} r="15" className={s.knob} />
            </g>
          </svg>
        </div>
        <div className={s.copy}>
          <Rise as="h2" className={s.title} lines={['The clock cuts', 'the limit.']} />
          <Rise as="p" className={s.lede} delay={180}>Scroll through a day in New York, or drag the copper hand.</Rise>
          <Rise delay={270}>
          <p className={s.state}><span ref={time}>{timeWords(first)}</span><span ref={phase}>{opening.weather}</span></p>
          <p ref={why} className={s.why}>{reason(opening)}</p>
          {weekend && (
            <button type="button" role="switch" aria-checked={off} className={s.switch} data-snow="7" onClick={() => setOff(!off)}>
              <span className={s.box} aria-hidden="true"><i /></span>Weekend
            </button>
          )}
          <p className={s.note}>
            {newYork(start).date}, from the NYSE calendar. The small arrow is the time in New York now.
          </p>
          </Rise>
        </div>
      </div>
    </section>
  );
}
