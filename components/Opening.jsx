'use client';
import { useEffect } from 'react';
import { FERN_REACH, ferns, seeded, shatter } from '../lib/opening/ice';
import { OPENING_KEY } from '../lib/opening/script';
import { useSnow } from './Snow';
import s from './Opening.module.css';

// milliseconds from the first frame
const GROW = 500;
const CRACK = 540;
const FALL = CRACK + 180;
const FADE = 1360;
const END = 1580;

const GRAVITY = 2400;
const STAGGER = 160;
const FROST = 0.92;
const FERN_WIDTHS = [2.4, 1.7, 1.1, 0.8, 0.6];
const BATCH = 400; // needles drawn at a time
const SHARE = 10; // milliseconds of drawing before the browser gets a turn, so a slow phone stays quick to answer

const clamp = (v) => Math.min(1, Math.max(0, v));

/** Frosted glass over the page that cracks and drops away. lib/opening/script.js decides if it plays. */
export default function Opening() {
  const snow = useSnow();

  useEffect(() => {
    const root = document.documentElement;
    if (root.dataset.opening === undefined) return;

    const canvas = document.createElement('canvas');
    canvas.className = s.sheet;
    canvas.setAttribute('aria-hidden', 'true');
    let raf = 0;
    let timer = 0;

    const finish = () => root.removeAttribute('data-opening');
    const clean = () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      watch.disconnect();
      window.removeEventListener('resize', finish);
      canvas.remove();
    };
    // Skipping, the safety timer and the normal end all remove the attribute; the canvas follows it.
    const watch = new MutationObserver(() => {
      if (root.dataset.opening === undefined) clean();
    });
    watch.observe(root, { attributes: true, attributeFilter: ['data-opening'] });
    window.addEventListener('resize', finish);

    try {
      const { jobs, frame } = prepare(canvas, (x, y) => snow.current?.burst(x, y, 60));
      let t0 = 0;
      const tick = (now) => {
        if (!t0) {
          t0 = now;
          document.body.append(canvas);
          root.dataset.opening = 'play';
          try { sessionStorage.setItem(OPENING_KEY, '1'); } catch {}
        }
        const t = now - t0;
        if (t >= END) return finish();
        if (t >= FALL && root.dataset.opening !== 'fall') root.dataset.opening = 'fall';
        frame(t);
        raf = requestAnimationFrame(tick);
      };
      const work = () => {
        const enough = performance.now() + SHARE;
        while (jobs.length && performance.now() < enough) jobs.shift()();
        if (jobs.length) timer = setTimeout(work, 0);
        else raf = requestAnimationFrame(tick);
      };
      work();
    } catch {
      finish(); // no canvas, no opening
    }
    return clean;
  }, [snow]);

  return null;
}

/** Returns { jobs, frame }: the drawing to do ahead of time, in small pieces, and then frame(ms). */
function prepare(canvas, burst) {
  const W = window.innerWidth;
  const H = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const layer = (c = document.createElement('canvas'), options) => {
    c.width = Math.round(W * dpr);
    c.height = Math.round(H * dpr);
    const g = c.getContext('2d', options);
    g.scale(dpr, dpr);
    return g;
  };
  const ctx = layer(canvas);
  const tokens = getComputedStyle(document.documentElement);
  const [ice, shade, white] = ['--ice-200', '--ice-500', '--snow'].map((n) => tokens.getPropertyValue(n).trim());
  const random = seeded(4663);
  const { cx, cy, R, rays, rings, shards } = shatter(W, H, random);

  const line = (points) => {
    const p = new Path2D();
    points.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
    return p;
  };

  // Thousands of tiny strokes: drawn on the CPU now, under the plain frost, so the GPU does not
  // stall on them in the first frames.
  const frost = layer(undefined, { willReadFrequently: true });
  frost.lineCap = 'round';
  const levels = ferns(W, H, random);
  const jobs = [];
  const needles = (colour, x, y, extra) => levels.forEach((segments, level) => {
    for (let i = 0; i < segments.length; i += BATCH) {
      jobs.push(() => {
        frost.setTransform(dpr, 0, 0, dpr, x * dpr, y * dpr);
        frost.strokeStyle = colour;
        frost.lineWidth = FERN_WIDTHS[level] + extra;
        frost.beginPath();
        for (const [x1, y1, x2, y2] of segments.slice(i, i + BATCH)) {
          frost.moveTo(x1, y1);
          frost.lineTo(x2, y2);
        }
        frost.stroke();
        frost.getImageData(0, 0, 1, 1); // do the drawing here, not on first use
      });
    }
  });
  needles(shade, 0.8, 1, 0.6); // a cool edge under white needles, so the ferns read on pale glass
  needles(white, 0, 0, 0);

  const mark = new Image();
  mark.src = '/sleet-logo.webp';
  const pane = (g) => {
    g.globalAlpha = FROST;
    g.fillStyle = ice;
    g.fillRect(0, 0, W, H);
    g.globalAlpha = 1;
  };
  const logo = (g) => {
    if (!mark.complete || !mark.naturalWidth) return;
    const h = Math.min(240, H * 0.32);
    const w = (h * mark.naturalWidth) / mark.naturalHeight;
    g.drawImage(mark, cx - w / 2, cy - h / 2, w, h);
  };

  const rayPaths = rays.map(line);
  const ringPaths = rings.map((segments) => {
    const p = new Path2D();
    for (const [a, b] of segments) p.addPath(line([a, b]));
    return p;
  });
  const pieces = [...shards].sort((a, b) => a.far - b.far).map((shard) => {
    const path = line(shard.points);
    path.closePath();
    const away = Math.atan2(shard.cy - cy, shard.cx - cx);
    const push = 90 + random() * 130;
    return {
      ...shard,
      path,
      vx: Math.cos(away) * push,
      vy: Math.sin(away) * push * 0.6,
      spin: (random() - 0.5) * 2.2,
      delay: shard.far * STAGGER,
    };
  });

  let glass = null; // the finished sheet as a pattern; made once, when it cracks
  const freeze = () => {
    const g = layer();
    pane(g);
    g.drawImage(frost.canvas, 0, 0, W, H);
    logo(g);
    glass = ctx.createPattern(g.canvas, 'no-repeat');
    glass.setTransform(new DOMMatrix().scale(1 / dpr));
    burst(cx, cy);
  };

  const cracks = (reach) => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, reach, 0, Math.PI * 2);
    ctx.clip();
    for (const [colour, width] of [[shade, 3.2], [white, 1.4]]) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = width;
      for (const p of rayPaths) ctx.stroke(p);
      for (const p of ringPaths) ctx.stroke(p);
    }
    ctx.restore();
  };

  const frame = (t) => {
    ctx.clearRect(0, 0, W, H);
    if (t < CRACK) {
      pane(ctx);
      const p = clamp(t / GROW);
      const reach = Math.hypot(W, H) * 0.5 * FERN_REACH * (1 - (1 - p) ** 1.4);
      ctx.save();
      ctx.beginPath();
      for (const [x, y] of [[0, 0], [W, 0], [W, H], [0, H]]) {
        ctx.moveTo(x + reach, y);
        ctx.arc(x, y, reach, 0, Math.PI * 2);
      }
      ctx.clip();
      ctx.drawImage(frost.canvas, 0, 0, W, H);
      ctx.restore();
      logo(ctx);
      return;
    }
    if (!glass) freeze();
    ctx.fillStyle = glass;
    if (t < FALL) {
      ctx.fillRect(0, 0, W, H);
      cracks(R * ((t - CRACK) / (FALL - CRACK)));
      return;
    }
    ctx.globalAlpha = 1 - clamp((t - FADE) / (END - FADE));
    ctx.strokeStyle = white;
    ctx.lineWidth = 1.4;
    // far pieces first, so the near ones that left earlier fall in front
    for (let i = pieces.length - 1; i >= 0; i--) {
      const q = pieces[i];
      const age = Math.max(0, t - FALL - q.delay) / 1000;
      ctx.save();
      ctx.translate(q.cx + q.vx * age, q.cy + q.vy * age + (GRAVITY / 2) * age * age);
      ctx.rotate(q.spin * age);
      ctx.translate(-q.cx, -q.cy);
      ctx.fill(q.path);
      ctx.stroke(q.path);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  };
  return { jobs, frame };
}
