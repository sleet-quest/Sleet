'use client';
import { useEffect, useRef } from 'react';
import { clamp, follow } from './motion';
import { prepareWidths } from './heading-widths';

const TRAIL = 0.12; // seconds the smoothed progress trails the scroll

// One animation frame loop for every scene. It stops when no scene is on screen.
const scenes = new Set();
let raf = 0;
let last = 0;
let lastY = 0;
let calm = null;

// The engine writes --gust on <html>, and everything that inherits it is styled again, headings are even
// laid out again, on screen or not. So <body> holds --gust at 0 in globals.css, and each scene passes the
// real one, in steps, to its own headings while they are on screen. `draw` gets it as info.gust.
const GUST_STEP = 0.05;
function shareGust() {
  const gust = Number(document.documentElement.style.getPropertyValue('--gust')) || 0;
  for (const s of scenes) {
    const want = s.live ? Math.min(gust, s.ready()) : 0;
    // the margin keeps a steady scroll from flickering between two steps
    if (Math.abs(want - s.gust) < GUST_STEP * 0.75 && (want > 0.02 || s.gust === 0)) continue;
    s.gust = Math.round(want / GUST_STEP) * GUST_STEP;
  }
  for (const s of scenes) {
    for (const el of s.heads) {
      const now = s.shown.has(el) ? s.gust : 0;
      if (s.wrote.get(el) === now) continue;
      s.wrote.set(el, now);
      el.style.setProperty('--gust', now.toFixed(2));
    }
  }
}

function frame(now) {
  raf = 0;
  const dt = clamp((now - last) / 1000, 0.001, 0.05);
  last = now;
  const y = window.scrollY;
  const moved = y - lastY;
  lastY = y;
  const vh = window.innerHeight;
  // a jump can pass a scene without ever showing it, so put those at their new end
  if (Math.abs(moved) > vh / 2) for (const s of scenes) if (!s.live) s.once = true;
  const busy = [...scenes].filter((s) => s.live || s.once);

  // Read everything first, then write, so the browser lays the page out once.
  for (const s of busy) {
    const { top, bottom, height } = s.el.getBoundingClientRect();
    const travel = height - vh;
    const at = travel > 0 ? -top / travel : (vh - top) / (vh + height);
    s.target = calm.matches ? 1 : clamp(at);
    Object.assign(s.info, { dt, now, top, bottom, vh, moved, calm: calm.matches, fresh: s.once, gust: s.gust });
    s.fns.current.read?.(s.info);
  }
  for (const s of busy) {
    // The first and last frames of a visit jump straight to the scroll position.
    if (s.once || calm.matches) Object.assign(s.spring, { x: s.target, v: 0 });
    else follow(s.spring, s.target, TRAIL, dt);
    s.once = false;
    s.progress.current = clamp(s.spring.x);
    s.fns.current.draw?.(s.progress.current, s.info);
  }
  shareGust();
  if (busy.some((s) => s.live)) wake();
}

function wake() {
  if (raf) return;
  raf = requestAnimationFrame(frame);
}

/**
 * Scroll progress of a section, 0 to 1, in a ref. Nothing here sets React state.
 * A section taller than the window runs from "top reaches the top" to "bottom reaches the bottom";
 * a shorter one runs over its whole pass through the window. With reduced motion it is always 1.
 *
 * `read(info)` may measure the page, `draw(progress, info)` may write to it. Both run once a frame,
 * only while the section is on screen, plus once when it is mounted and once when it leaves.
 */
export function useScene(section, { read, draw } = {}) {
  const progress = useRef(0);
  const fns = useRef({});

  useEffect(() => {
    fns.current = { read, draw };
  });

  useEffect(() => {
    calm ??= window.matchMedia('(prefers-reduced-motion: reduce)');
    const el = section.current;
    const scene = { el, fns, progress, spring: { x: 0, v: 0 }, info: {}, live: false, once: true, gust: 0 };
    scene.heads = [...el.querySelectorAll('h1, h2')].filter((head) => head.closest('section') === el);
    scene.shown = new Set();
    scene.wrote = new Map();
    const widths = scene.heads.map((head) => prepareWidths(head, GUST_STEP));
    scene.ready = () => Math.min(1, ...widths.map((w) => w.ready));
    const heads = new IntersectionObserver((list) => {
      for (const e of list) scene.shown[e.isIntersecting ? 'add' : 'delete'](e.target);
      start();
    });
    const start = () => {
      if (!raf) last = performance.now();
      wake();
    };
    scenes.add(scene);
    const watch = new IntersectionObserver(([e]) => {
      if (scene.live === e.isIntersecting) return;
      scene.live = e.isIntersecting;
      scene.once = true;
      start();
    });
    watch.observe(el);
    for (const head of scene.heads) heads.observe(head);
    // off-screen scenes still need their resting state redrawn when the window changes
    const again = () => {
      if (!scene.live) scene.once = true;
      start();
    };
    window.addEventListener('resize', again);
    calm.addEventListener('change', again);
    start();
    return () => {
      scenes.delete(scene);
      watch.disconnect();
      heads.disconnect();
      for (const w of widths) w.stop();
      window.removeEventListener('resize', again);
      calm.removeEventListener('change', again);
    };
  }, [section]);

  return progress;
}
