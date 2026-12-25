'use client';
import { useEffect, useRef, useState } from 'react';
import { createKit } from '../lib/stage/kit';
import { addView } from '../lib/stage/stage';
import { useSnowHeld } from './Snow';
import s from './Backdrop.module.css';

/**
 * A 3D scene that fills its box behind the page's words. Decoration only, so it is hidden from screen readers and takes no clicks.
 * `load` and `state` are as in Scene3D. `still` is the picture that stays with reduced motion and without WebGL.
 * The snow switch in the header stops it too: the scene reads `state.current.held`.
 */
export default function Backdrop({ load, state, still, className = '' }) {
  const box = useRef(null);
  const first = useRef(load);
  const { held } = useSnowHeld();
  const [calm, setCalm] = useState(true);

  useEffect(() => { state.current.held = held; }, [held, state]);
  useEffect(() => {
    const ask = window.matchMedia('(prefers-reduced-motion: reduce)');
    const see = () => setCalm(ask.matches);
    see();
    ask.addEventListener('change', see);
    return () => ask.removeEventListener('change', see);
  }, []);
  useEffect(() => {
    if (calm) return undefined;
    return addView(box.current, async (T) => {
      const { default: build } = await first.current();
      const kit = createKit(T);
      return { ...build(kit, state), dispose: kit.dispose };
    });
  }, [calm, state]);

  return (
    <div ref={box} className={`${s.box} ${className}`} aria-hidden="true">
      <img className={s.still} src={still} alt="" width="1600" height="900" loading="lazy" decoding="async" />
    </div>
  );
}
