'use client';
import { useRef } from 'react';
import { clamp, drop, follow, lerp, smooth } from '../../lib/motion';
import { useScene } from '../../lib/use-scene';
import { useSnow } from '../Snow';
import { useFall } from './CrystalLayer';
import s from './Shards.module.css';

// `at` is the scroll progress of the landing
const BEATS = [
  {
    at: 0.24, title: 'The vault.', parts: ['base'], snow: 34,
    text: 'A contract that holds the money. Nobody but you can withdraw.',
  },
  {
    at: 0.53, title: 'You.', parts: ['main'], snow: 30,
    text: 'Your wallet sets every limit, and can freeze or empty the vault at any hour.',
  },
  {
    at: 0.82, title: 'Your agents.', parts: ['left', 'right'], snow: 14,
    text: 'Each has its own key, its own limits and its own list of addresses it may pay.',
  },
];
const RUN = 0.18; // progress a piece takes to reach the air above its panel
const DIP = 6; // px a panel gives when it is hit
const DIP_TIME = 0.34;
const SUNK = 7; // px of each tip that stands in the snow

export default function Shards() {
  const root = useRef(null);
  const stage = useRef(null);
  const panels = useRef([]);
  const state = useRef(BEATS.map(() => ({ down: false, x: 0, v: 0, bounced: false, since: 1, box: null })));
  const size = useRef({ w: 0, h: 0, narrow: false });
  const fall = useFall();
  const snow = useSnow();

  useScene(root, {
    read() {
      const { offsetWidth: w, offsetHeight: h } = stage.current;
      size.current = { w, h, narrow: w <= 820 };
      state.current.forEach((b, i) => {
        const { offsetLeft: x, offsetTop: y, offsetWidth } = panels.current[i];
        b.box = { x, y, w: offsetWidth };
      });
    },
    draw(progress, { dt, top, bottom, vh, calm, fresh }) {
      const { w, h, narrow } = size.current;
      const f = fall.current;
      const stageTop = calm || top > 0 ? top : Math.min(0, bottom - h);
      const unit = narrow ? Math.min(w * 0.295, h * 0.2) : Math.min(w * 0.15, h * 0.25);
      const hovers = narrow ? [0.1, 0.1, 0.1] : [0.075, 0.12, 0.14]; // the first stays clear of the heading

      f.near = clamp(1 - top / vh);
      f.hang.x = w * (narrow ? 0.5 : 0.75);
      f.hang.y = h * (narrow ? 0.25 : 0.36) + (calm ? top : 0);
      f.hang.unit = unit * (narrow ? 0.86 : 1);

      BEATS.forEach((beat, i) => {
        const b = state.current[i];
        const near = calm ? 1 : smooth((progress - beat.at + RUN) / (RUN - 0.015));
        if (i === 0) f.still = near;

        if (!b.down && (calm || progress >= beat.at)) {
          Object.assign(b, { down: true, v: 0, bounced: false });
          if (calm || fresh) Object.assign(b, { x: 0, bounced: true });
        } else if (b.down && progress < beat.at - 0.01) b.down = false;

        const centre = b.box.x + b.box.w / 2;
        const spread = Math.min(b.box.w * 0.22, unit * 0.42);
        const spots = beat.parts.map((name, k) => {
          if (narrow) return w * [[0.24], [0.53], [0.745, 0.895]][i][k];
          return centre + (beat.parts.length > 1 ? (k ? spread : -spread) : 0);
        });

        if (!b.down) follow(b, h * hovers[i], 0.16, dt);
        else if (drop(b, dt)) {
          b.since = 0;
          for (const x of spots) snow.current?.burst(x, stageTop + b.box.y, beat.snow);
        }
        b.since = Math.min(1, b.since + dt);
        const dip = b.since < DIP_TIME ? DIP * Math.sin((Math.PI * b.since) / DIP_TIME) : 0;
        const rise = (1 - near) * (h - b.box.y + 60);
        panels.current[i].style.transform = calm ? '' : `translate3d(0, ${(rise + dip).toFixed(1)}px, 0)`;

        beat.parts.forEach((name, k) => {
          const to = f.parts[name];
          to.x = spots[k];
          to.y = stageTop + b.box.y + SUNK + dip - b.x;
          to.scale = lerp(1, 1.25, Number(beat.parts.length > 1 && !narrow));
          to.mix = near;
        });
      });
    },
  });

  return (
    <section ref={root} className={s.track}>
      <div ref={stage} className={s.stage}>
        <h2 className={s.title}>
          <span>Three pieces.</span>
          <span>One of them is you.</span>
        </h2>
        {BEATS.map((beat, i) => (
          <div key={beat.title} ref={(el) => { panels.current[i] = el; }} className={s.panel} data-snow="16">
            <h3>{beat.title}</h3>
            <p>{beat.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
