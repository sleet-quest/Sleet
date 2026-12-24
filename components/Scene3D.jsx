'use client';
import { useEffect, useRef, useState } from 'react';
import { createKit } from '../lib/stage/kit';
import { addView } from '../lib/stage/stage';
import s from './Scene3D.module.css';

/**
 * A 3D picture in its own box, drawn with the site's one renderer.
 * `load` imports the scene file; its default export is build(kit, state) and returns a view for lib/stage/stage.js.
 * `state` is a ref the scene reads in every frame. `children` is the still picture of the same scene: it shows
 * before WebGL is ready, without it, and with reduced motion. `onReady(true)` says the still one is covered.
 */
export default function Scene3D({ label, load, state, className = '', onReady, children }) {
  const box = useRef(null);
  const first = useRef({ load, onReady });
  const [calm, setCalm] = useState(true);

  useEffect(() => {
    const ask = window.matchMedia('(prefers-reduced-motion: reduce)');
    const see = () => setCalm(ask.matches);
    see();
    ask.addEventListener('change', see);
    return () => ask.removeEventListener('change', see);
  }, []);

  useEffect(() => {
    if (calm) return undefined;
    const make = async (T) => {
      const { default: build } = await first.current.load();
      const kit = createKit(T);
      return { ...build(kit, state), dispose: kit.dispose };
    };
    return addView(box.current, make, { onReady: first.current.onReady });
  }, [calm, state]);

  return (
    <div ref={box} className={`${s.box} ${className}`} role="img" aria-label={label}>
      <div className={s.still}>{children}</div>
    </div>
  );
}

/** Paths from lib/stage/still.js. `w` and `h` are the size they were worked out for. */
export function Still({ paths, w, h }) {
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {paths.map(({ d, fill, stroke, opacity }, i) => (stroke
        ? <path key={i} d={d} fill="none" stroke={stroke} />
        : <path key={i} d={d} fill={fill} opacity={opacity} stroke={opacity ? undefined : fill} strokeWidth={opacity ? undefined : 0.6} />))}
    </svg>
  );
}
