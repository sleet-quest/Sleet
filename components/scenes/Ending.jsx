'use client';
import { useEffect, useRef } from 'react';
import { smooth } from '../../lib/motion';
import { useScene } from '../../lib/use-scene';
import Rise from '../Rise';
import { useFall } from './CrystalLayer';
import s from './Ending.module.css';

const LAND = 0.9; // scroll progress at which the mark stands on the ledge
const TIP = 0.99; // crystal units from the centre of the mark down to its tip
const SUNK = 9; // px of the tip that stands in the snow

/** The four pieces close and come to rest on the ledge, following the scroll both ways. */
export default function Ending({ contracts }) {
  const root = useRef(null);
  const rail = useRef(null);
  const stage = useRef(null);
  const title = useRef(null);
  const ledge = useRef(null);
  const size = useRef({ w: 0, h: 0, y: 0, sky: 0 });
  const fall = useFall();

  useScene(root, {
    read() {
      size.current = { w: stage.current.offsetWidth, h: stage.current.offsetHeight, y: ledge.current.offsetTop, sky: title.current.offsetTop + title.current.offsetHeight };
    },
    draw(progress, { top, bottom, vh, calm }) {
      const here = top < vh && bottom > 0;
      fall.current.move(here ? rail.current : null);
      if (!here) return;
      const { w, h, y, sky } = size.current;
      const narrow = w <= 820;
      const closed = calm ? 1 : smooth(progress / 0.7);
      const down = calm ? 1 : smooth(progress / LAND);
      // on a phone the whole mark, also while it is open, stays between the title and the ledge
      const unit = narrow ? Math.min(w * 0.3, (y - sky) * 0.37) : Math.min(w * 0.17, y * 0.34);
      fall.current.place({
        x: w * (narrow ? 0.5 : 0.76),
        y: y + SUNK - TIP * unit - (1 - down) * (narrow ? 0 : h * 0.16),
        unit, open: 1 - closed, still: closed,
      });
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
        <Rise ref={title} as="h2" className={s.title} lines={['The fall', 'ends here.']} />
        <Rise ref={ledge} delay={180}>
          <div className={s.ledge} data-snow="22">
            <p>Set the limit while New York is awake. The clock does the rest. Unaudited, so start with an amount you can lose.</p>
            <div className={s.links}>
              <a href="/app" className={s.open}>Open a vault</a>
              <a href={contracts} className={s.read} target="_blank" rel="noreferrer">Read the contracts</a>
            </div>
          </div>
        </Rise>
      </div>
    </section>
  );
}
