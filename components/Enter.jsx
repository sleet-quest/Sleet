'use client';
import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { createFlight } from '../lib/enter/tunnel';
import s from './Enter.module.css';

const PATIENCE = 9000; // ms until the browser loads the page itself
const inApp = (path) => path === '/app' || path.startsWith('/app/');

/** The link to the app that a click means to follow in this window, or null. */
function wanted(e) {
  if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return null;
  const a = e.target.closest?.('a[href]');
  if (!a || a.target === '_blank' || a.hasAttribute('download') || a.origin !== window.location.origin || !inApp(a.pathname)) return null;
  return a;
}

/**
 * The way into the app. Every link to /app on every page goes through here: the tapped button opens into a passage of ice,
 * the page loads during the flight, and the end of the passage is the app itself. Without motion, or if the canvas fails,
 * the page simply opens. A page that does not come in time is loaded the ordinary way, so nobody is left in the passage.
 */
export default function Enter() {
  const router = useRouter();
  const path = usePathname() ?? '';
  const canvas = useRef(null);
  const now = useRef(path);
  const trip = useRef(null); // the flight that is under way
  const [flying, setFlying] = useState(false);

  useEffect(() => { now.current = path; }, [path]);

  useEffect(() => {
    const end = () => {
      if (!trip.current) return;
      cancelAnimationFrame(trip.current.raf);
      clearTimeout(trip.current.late);
      trip.current = null;
      setFlying(false);
    };
    const start = (href, from) => {
      const el = canvas.current;
      const g = el.getContext('2d');
      const [w, h] = [window.innerWidth, window.innerHeight];
      const sharp = Math.min(window.devicePixelRatio || 1, w < 700 ? 1.5 : 1.25);
      el.width = Math.round(w * sharp);
      el.height = Math.round(h * sharp);
      g.scale(sharp, sharp);
      const flight = createFlight(g, { w, h, from });
      const me = { raf: 0, late: setTimeout(() => window.location.assign(href), PATIENCE) };
      trip.current = me;
      let t0 = 0;
      let there = 0; // frames since the app is the page
      const tick = (time) => {
        t0 ||= time;
        if (inApp(now.current)) there += 1;
        let over = true;
        try { over = flight.frame((time - t0) / 1000, there > 2); } catch { /* the page is there or on its way */ }
        if (over) end();
        else me.raf = requestAnimationFrame(tick);
      };
      setFlying(true);
      me.raf = requestAnimationFrame(tick);
    };
    const onClick = (e) => {
      const a = wanted(e);
      if (!a) return;
      e.preventDefault();
      if (trip.current) return; // a second tap on the way in
      const href = `${a.pathname}${a.search}${a.hash}`;
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!calm && !inApp(now.current)) {
        const box = a.getBoundingClientRect();
        // the keyboard has no point of its own, so its flight starts in the middle of the link
        const from = e.detail ? { x: e.clientX, y: e.clientY } : { x: box.left + box.width / 2, y: box.top + box.height / 2 };
        try { start(href, from); } catch { end(); }
      }
      router.push(href);
    };
    const warm = (e) => {
      const a = e.target.closest?.('a[href^="/app"]');
      if (a && !inApp(now.current)) router.prefetch('/app');
    };
    const onKey = (e) => { if (e.key === 'Escape' && trip.current && inApp(now.current)) end(); };
    document.addEventListener('click', onClick);
    document.addEventListener('pointerover', warm, { passive: true });
    document.addEventListener('focusin', warm);
    document.addEventListener('keydown', onKey);
    window.addEventListener('pagehide', end);
    return () => {
      end();
      document.removeEventListener('click', onClick);
      document.removeEventListener('pointerover', warm);
      document.removeEventListener('focusin', warm);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('pagehide', end);
    };
  }, [router]);

  return (
    <>
      <canvas ref={canvas} className={s.flight} data-on={flying || undefined} aria-hidden="true" />
      <p role="status" className={s.said}>{flying && 'Opening the app'}</p>
    </>
  );
}
