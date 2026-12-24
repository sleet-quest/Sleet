'use client';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { createSnow } from '../lib/snow/engine';
import s from './Snow.module.css';

const SnowContext = createContext({ current: null });
/** useSnow().current?.setWeather('deep') and .burst(x, y) from any client component */
export const useSnow = () => useContext(SnowContext);

const KEY = 'sleet-snow'; // 'held' in localStorage while the visitor wants stillness
const HeldContext = createContext({ held: false, toggle() {} });
/** { held, toggle } for components/SnowSwitch.jsx */
export const useSnowHeld = () => useContext(HeldContext);

export default function Snow({ children }) {
  const back = useRef(null);
  const front = useRef(null);
  const api = useRef(null);
  const path = usePathname();
  const [held, setHeld] = useState(false);

  useEffect(() => {
    api.current = createSnow({ back: back.current, front: front.current });
    let saved = null;
    try { saved = localStorage.getItem(KEY); } catch {} // storage can be blocked
    if (saved === 'held') {
      api.current.setPaused(true);
      setHeld(true);
    }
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
    api.current?.setPaused(!held);
    setHeld(!held);
    try {
      if (held) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, 'held');
    } catch {} // it still works, for this visit
  };

  return (
    <SnowContext.Provider value={api}>
      <canvas ref={back} className={s.back} aria-hidden="true" />
      <HeldContext.Provider value={{ held, toggle }}>{children}</HeldContext.Provider>
      <canvas ref={front} className={s.front} aria-hidden="true" />
    </SnowContext.Provider>
  );
}
