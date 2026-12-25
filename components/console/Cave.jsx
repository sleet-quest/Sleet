'use client';
import { useEffect, useRef } from 'react';
import { drawTunnel } from '../../lib/enter/tunnel';
import { follow } from '../../lib/motion';
import { useSnowHeld } from '../Snow';
import s from './Console.module.css';

/** The walls of the passage round the app. Each function lies one step deeper in, and the walls move only on the way there. */
export default function Cave({ depth }) {
  const canvas = useRef(null);
  const eye = useRef({ x: 40.35, v: 0 });
  const { held } = useSnowHeld();

  useEffect(() => {
    const el = canvas.current;
    const g = el.getContext('2d');
    if (!g) return undefined;
    const calm = held || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const goal = 40.35 + depth * 1.3;
    let raf = 0;
    let last = 0;
    const draw = () => {
      const [w, h] = [el.clientWidth, el.clientHeight];
      if (!w || !h) return;
      const sharp = Math.min(window.devicePixelRatio || 1, 1.25);
      if (el.width !== Math.round(w * sharp) || el.height !== Math.round(h * sharp)) {
        el.width = Math.round(w * sharp);
        el.height = Math.round(h * sharp);
      }
      g.setTransform(sharp, 0, 0, sharp, 0, 0);
      g.clearRect(0, 0, w, h);
      drawTunnel(g, { w, h, z: eye.current.x, dim: 0.46, roll: (eye.current.x - 40) * 0.035 });
    };
    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - (last || now)) / 1000));
      last = now;
      follow(eye.current, goal, 0.55, dt);
      const there = Math.abs(eye.current.x - goal) < 0.002;
      if (there) eye.current = { x: goal, v: 0 };
      draw();
      if (!there) raf = requestAnimationFrame(tick);
    };
    if (calm) eye.current = { x: goal, v: 0 };
    raf = requestAnimationFrame(tick);
    const size = new ResizeObserver(draw);
    size.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      size.disconnect();
    };
  }, [depth, held]);

  return <canvas ref={canvas} className={s.cave} aria-hidden="true" />;
}
