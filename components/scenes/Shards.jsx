'use client';
import { useRef } from 'react';
import { lerp, smooth } from '../../lib/motion';
import { useScene } from '../../lib/use-scene';
import Rise from '../Rise';
import { useFall } from './CrystalLayer';
import s from './Shards.module.css';

// `at` is the scroll progress at which a piece starts to come down on its panel
const BEATS = [
  {
    at: 0.2, title: 'The vault.', parts: ['base'],
    text: 'A contract that holds the money. Nobody but you can withdraw.',
  },
  {
    at: 0.48, title: 'You.', parts: ['main'],
    text: 'Your wallet sets every limit, and can freeze or empty the vault at any hour.',
  },
  {
    at: 0.76, title: 'Your agents.', parts: ['left', 'right'],
    text: 'Each has its own key, its own limits and its own list of addresses it may pay.',
  },
];
const RUN = 0.18; // progress a piece takes to reach the air above its panel
const DOWN = 0.13; // progress it takes to settle on it
const BASE = 1.2; // crystal units the copper base stands high, with a little air
const SUNK = 7; // px of each tip that stands in the snow

/** The pieces follow the scroll alone, both ways: over to their panel, then slowly down onto it. */
export default function Shards() {
  const root = useRef(null);
  const stage = useRef(null);
  const head = useRef(null);
  const panels = useRef([]);
  const size = useRef({ w: 0, h: 0, narrow: false, sky: 0, boxes: [] });
  const fall = useFall();

  useScene(root, {
    read() {
      const { offsetWidth: w, offsetHeight: h } = stage.current;
      const text = head.current.lastElementChild;
      size.current = {
        w, h, narrow: w <= 820,
        sky: text.offsetTop + text.offsetHeight, // the bottom of the words: on a wide window the head itself reaches down to the panels
        boxes: panels.current.map((el) => ({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth })),
      };
    },
    draw(progress, { top, bottom, vh, calm }) {
      const { w, h, narrow, sky, boxes } = size.current;
      const f = fall.current;
      const stageTop = calm || top > 0 ? top : Math.min(0, bottom - h);
      const air = boxes[0].y - sky; // between the heading and the first panel, where the base must fit
      const unit = narrow ? Math.min(w * 0.26, air * 0.34) : Math.min(w * 0.14, h * 0.23, air / BASE);

      f.near = top < vh;
      f.hang.x = w * (narrow ? 0.5 : 0.74);
      f.hang.y = stageTop + (narrow ? sky + air * 0.46 : h * 0.34);
      f.hang.unit = unit * (narrow ? 0.86 : 1);

      BEATS.forEach((beat, i) => {
        const box = boxes[i];
        const near = calm ? 1 : smooth((progress - beat.at + RUN) / RUN);
        const down = calm ? 1 : smooth((progress - beat.at) / DOWN);
        if (i === 0) f.still = near;
        panels.current[i].toggleAttribute('data-on', down > 0.98);
        // on a phone the later panels slide up over the first one
        panels.current[i].style.transform = calm || !narrow || !i ? '' : `translate3d(0, ${((1 - near) * (h - box.y + 60)).toFixed(1)}px, 0)`;

        const spread = Math.min(box.w * 0.22, unit * 0.42);
        beat.parts.forEach((name, k) => {
          const to = f.parts[name];
          const two = beat.parts.length > 1;
          to.x = narrow ? w * [[0.24], [0.53], [0.745, 0.895]][i][k] : box.x + box.w / 2 + (two ? (k ? spread : -spread) : 0);
          to.y = stageTop + box.y + SUNK - (1 - down) * (i || narrow ? h * 0.1 : Math.min(h * 0.1, Math.max(0, air - BASE * unit)));
          to.scale = lerp(1, 1.25, Number(two && !narrow));
          to.mix = near;
        });
      });
    },
  });

  return (
    <section ref={root} className={s.track} id="how">
      <div ref={stage} className={s.stage}>
        <div ref={head} className={s.head}>
          <Rise as="h2" className={s.title} lines={['Three pieces.', 'One of them is you.']} />
          <Rise as="p" className={s.lede} delay={180}>Each piece of the crystal stands for one part of Sleet.</Rise>
        </div>
        {BEATS.map((beat, i) => (
          <Rise key={beat.title} ref={(el) => { panels.current[i] = el; }} className={s.step} delay={i * 90}>
            <div className={s.panel} data-snow="16">
              <h3>{beat.title}</h3>
              <p>{beat.text}</p>
            </div>
          </Rise>
        ))}
      </div>
    </section>
  );
}
