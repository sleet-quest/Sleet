'use client';
import { useEffect, useRef } from 'react';
import { clamp, follow } from './motion';

export const HEAD = 68; // px, the sticky header; --head in styles/tokens.css is the same number
const TRAIL = 0.2; // seconds the smoothed progress trails the scroll

// One animation frame loop for every scene. It stops when no scene is on screen.
const scenes = new Set();
let raf = 0;
let last = 0;
let lastY = 0;
let calm = null;

function frame(now) {
  raf = 0;
  const dt = clamp((now - last) / 1000, 0.001, 0.05);
  last = now;
  const y = window.scrollY;
  const moved = y - lastY;
  lastY = y;
  const vh = window.innerHeight - HEAD;
  // a jump can pass a scene without ever showing it, so put those at their new end
  if (Math.abs(moved) > vh / 2) for (const s of scenes) if (!s.live) s.once = true;
  const busy = [...scenes].filter((s) => s.live || s.once);

  // Read everything first, then write, so the browser lays the page out once.
  for (const s of busy) {
    const box = s.el.getBoundingClientRect();
    const { height } = box;
    const top = box.top - HEAD;
    const bottom = box.bottom - HEAD;
    const travel = height - vh;
    const at = travel > 0 ? -top / travel : (vh - top) / (vh + height);
    s.target = calm.matches ? 1 : clamp(at);
    Object.assign(s.info, { dt, top, bottom, vh, calm: calm.matches, fresh: s.once });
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
 * `info` is { dt, top, bottom, vh, calm, fresh }: `top` and `bottom` count from under the header and `vh` is
 * the height below it, so a pinned stage uses `top: var(--head)` and `height: calc(100svh - var(--head))`.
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
    const scene = { el, fns, progress, spring: { x: 0, v: 0 }, info: {}, live: false, once: true };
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
      window.removeEventListener('resize', again);
      calm.removeEventListener('change', again);
    };
  }, [section]);

  return progress;
}
