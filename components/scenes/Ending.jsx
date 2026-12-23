'use client';
import { useEffect, useRef } from 'react';
import { drop, follow, smooth } from '../../lib/motion';
import { useScene } from '../../lib/use-scene';
import { useSnow } from '../Snow';
import { useFall } from './CrystalLayer';
import s from './Ending.module.css';

const LAND = 0.66; // scroll progress of the landing
const TIP = 0.99; // crystal units from the centre of the mark down to its tip
const SUNK = 9; // px of the tip that stands in the snow
const DIP = 7;
const DIP_TIME = 0.36;

export default function Ending({ contracts }) {
  const root = useRef(null);
  const rail = useRef(null);
  const stage = useRef(null);
  const ledge = useRef(null);
  const size = useRef({ w: 0, h: 0, y: 0 });
  const state = useRef({ down: false, x: 0, v: 0, bounced: false, since: 1 });
  const fall = useFall();
  const snow = useSnow();

  useScene(root, {
    read() {
      size.current = { w: stage.current.offsetWidth, h: stage.current.offsetHeight, y: ledge.current.offsetTop };
    },
    draw(progress, { dt, top, bottom, vh, calm, fresh }) {
      const here = top < vh && bottom > 0;
      fall.current.move(here ? rail.current : null);
      if (!here) return;

      const { w, h, y } = size.current;
      const b = state.current;
      const narrow = w <= 820;
      const closed = calm ? 1 : smooth(progress / (LAND - 0.1));
      const unit = Math.min(w * (narrow ? 0.3 : 0.17), y * (narrow ? 0.26 : 0.3));

      if (!b.down && (calm || progress >= LAND)) {
        Object.assign(b, { down: true, v: 0, bounced: false });
        if (calm || fresh) Object.assign(b, { x: 0, bounced: true });
      } else if (b.down && progress < LAND - 0.01) b.down = false;

      const x = w * (narrow ? 0.5 : 0.76);
      const stageTop = calm || top > 0 ? top : Math.min(0, bottom - h);
      const hover = h * (0.13 + (1 - closed) * 0.42);
      if (!b.down) {
        if (fresh) Object.assign(b, { x: hover, v: 0 });
        else follow(b, hover, 0.16, dt);
      } else if (drop(b, dt)) {
        b.since = 0;
        snow.current?.burst(x, stageTop + y, 64);
      }
      b.since = Math.min(1, b.since + dt);
      const dip = b.since < DIP_TIME ? DIP * Math.sin((Math.PI * b.since) / DIP_TIME) : 0;
      ledge.current.style.transform = dip ? `translate3d(0, ${dip.toFixed(1)}px, 0)` : '';

      fall.current.place({ x, y: y + SUNK + dip - TIP * unit - b.x, unit, open: 1 - closed, still: closed });
    },
  });

  // give the crystal back before React removes this section
  useEffect(() => {
    const f = fall.current;
    return () => f.move(null);
  }, [fall]);

  return (
    <section ref={root} className={s.track}>
      <div ref={rail} className={s.rail} />
      <div ref={stage} className={s.stage}>
        <h2 className={s.title}><span>The fall</span> <span>ends here.</span></h2>
        <div ref={ledge} className={s.ledge} data-snow="22">
          <p>Set the limit while New York is awake. The clock does the rest. Unaudited, so start with an amount you can lose.</p>
          <div className={s.links}>
            <a href="/app" className={s.open}>Open a vault</a>
            <a href={contracts} className={s.read} target="_blank" rel="noreferrer">Read the contracts</a>
          </div>
        </div>
      </div>
    </section>
  );
}
