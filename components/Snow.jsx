'use client';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { createSnow } from '../lib/snow/engine';
import s from './Snow.module.css';

const SnowContext = createContext({ current: null });
/** useSnow().current?.burst(x, y) and .setWeather('deep') from any client component */
export const useSnow = () => useContext(SnowContext);

export default function Snow({ children }) {
  const back = useRef(null);
  const front = useRef(null);
  const api = useRef(null);
  const path = usePathname();
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    api.current = createSnow({ back: back.current, front: front.current });
    return () => {
      api.current?.destroy();
      api.current = null;
    };
  }, []);

  useEffect(() => {
    const id = requestAnimationFrame(() => api.current?.refresh());
    return () => cancelAnimationFrame(id);
  }, [path]);

  const toggle = () => {
    api.current?.setPaused(!paused);
    setPaused(!paused);
  };

  return (
    <SnowContext.Provider value={api}>
      <canvas ref={back} className={s.back} aria-hidden="true" />
      <div className={s.page}>{children}</div>
      <canvas ref={front} className={s.front} aria-hidden="true" />
      <button type="button" className={s.toggle} onClick={toggle} aria-pressed={paused}>
        {paused ? 'Let it snow' : 'Hold the snow'}
      </button>
    </SnowContext.Provider>
  );
}
