'use client';
import { useEffect, useState } from 'react';

/** Unix seconds, once a second. Null on the server and in the first render, so hydration matches. */
export function useNow() {
  const [now, setNow] = useState(null);
  useEffect(() => {
    let id = 0;
    const tick = () => {
      const ms = Date.now();
      setNow(Math.floor(ms / 1000));
      id = setTimeout(tick, 1000 - (ms % 1000) + 5);
    };
    tick();
    return () => clearTimeout(id);
  }, []);
  return now;
}
