// Sleet snow engine. No dependencies, one animation frame loop, two canvases.
//
//   back   far and middle flakes, sits behind the page content
//   front  near flakes and the snow that has settled on elements, sits above it
//
// Any element with data-snow collects snow on its top edge:
//   <div data-snow>            normal
//   <div data-snow="22">       maximum depth in px
// The engine also paints page grounds, so flakes stay visible over every section:
//   <section data-ground="snowfield">   pale ground with a drifted top edge, flakes turn slate
//   <section data-ground="ember">       deep copper ground
// Fast scrolling bends the wind, stretches flakes into streaks and shakes settled snow loose.
// The pointer brushes snow away. Snow never stops; the weather only changes how hard it falls.

const WEATHER = {
  thaw: { density: 0.6, speed: 0.8, wind: 10, settle: 0.6 },
  frost: { density: 0.85, speed: 1, wind: 24, settle: 1 },
  deep: { density: 1, speed: 1.25, wind: 48, settle: 1.5 },
};

// share of all flakes, size range in px, fall speed px/s, how much it follows the scroll, alpha
const LAYERS = [
  { share: 0.52, size: [0.7, 1.5], fall: 34, follow: 0.12, alpha: 0.5, front: false },
  { share: 0.33, size: [1.5, 3], fall: 66, follow: 0.34, alpha: 0.75, front: false },
  { share: 0.15, size: [3, 6.5], fall: 118, follow: 0.8, alpha: 0.85, front: true },
];

const GROUNDS = {
  snowfield: { fill: '#eef2f3', pale: true },
  ember: { fill: '#3a140a', pale: false },
};
const SLATE = [138, 156, 163]; // flake colour over a pale ground

const COL = 4; // width of one settled-snow column in px
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rand = (a, b) => a + Math.random() * (b - a);

export function createSnow({ back, front, weather = 'frost', max = 520, color = [247, 249, 250] }) {
  const bctx = back.getContext('2d');
  const fctx = front.getContext('2d');
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const rgb = color.join(',');

  let W = 0;
  let H = 0;
  let dpr = 1;
  let raf = 0;
  let last = 0;
  let lastScroll = window.scrollY;
  let gust = 0; // smoothed scroll speed, px/s, signed
  let clock = 0;
  let quality = 1;
  let slow = 0;
  let paused = false;
  let dead = false;
  let sky = { ...WEATHER[weather] };
  let target = WEATHER[weather];
  let flakes = [];
  const puffs = [];
  let grounds = []; // { el, fill, pale, top, bottom }
  let shownGust = -1;
  const banks = new Map(); // element -> { h: Float32Array, max, rect }
  const pointer = { x: -999, y: -999, vx: 0 };

  const soft = sprite(false, rgb);
  const crisp = sprite(true, rgb);
  const slate = SLATE.join(',');
  const softSlate = sprite(false, slate);
  const crispSlate = sprite(true, slate);
  const WHITE_LINE = `rgb(${rgb})`;
  const SLATE_LINE = `rgb(${slate})`;

  // As a bitmap where the browser can: a canvas is checked for changes at every draw.
  function sprite(sharp, rgb) {
    const bitmap = typeof OffscreenCanvas !== 'undefined' && OffscreenCanvas.prototype.transferToImageBitmap;
    const c = bitmap ? new OffscreenCanvas(48, 48) : document.createElement('canvas');
    c.width = c.height = 48;
    const g = c.getContext('2d');
    if (!sharp) {
      const r = g.createRadialGradient(24, 24, 0, 24, 24, 24);
      r.addColorStop(0, `rgba(${rgb},1)`);
      r.addColorStop(0.4, `rgba(${rgb},.75)`);
      r.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = r;
      g.fillRect(0, 0, 48, 48);
      return bitmap ? c.transferToImageBitmap() : c;
    }
    // a small six-armed crystal for the near layer
    g.translate(24, 24);
    g.strokeStyle = `rgba(${rgb},.95)`;
    g.lineWidth = 2.6;
    g.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      g.rotate(Math.PI / 3);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, -20);
      g.moveTo(0, -11);
      g.lineTo(5, -16);
      g.moveTo(0, -11);
      g.lineTo(-5, -16);
      g.stroke();
    }
    return bitmap ? c.transferToImageBitmap() : c;
  }

  // Only what is within half a window of the screen is measured each frame. A bank goes by its section,
  // because a panel inside a pinned scene can be off to the side and still gather snow.
  const near = new Set();
  const areas = new Set();
  const areaOf = (el) => el.closest('section') ?? el;
  const nearby = new IntersectionObserver((list) => {
    for (const e of list) {
      if (e.isIntersecting) near.add(e.target);
      else near.delete(e.target);
    }
  }, { rootMargin: '50% 0px' });
  function watchAreas() {
    const now = new Set([...grounds.map((g) => g.el), ...[...banks.values()].map((b) => b.area)]);
    for (const el of areas) {
      if (now.has(el)) continue;
      nearby.unobserve(el);
      areas.delete(el);
      near.delete(el);
    }
    for (const el of now) {
      if (areas.has(el)) continue;
      areas.add(el);
      near.add(el); // until the observer says otherwise
      nearby.observe(el);
    }
  }

  function makeFlake(layer, anywhere) {
    const depth = Math.random();
    return {
      layer,
      x: rand(-60, W + 60),
      y: anywhere ? rand(-20, H) : rand(-60, -10),
      r: layer.size[0] + depth * (layer.size[1] - layer.size[0]),
      v: layer.fall * (0.75 + depth * 0.5),
      sway: rand(6, 22),
      beat: rand(0.4, 1.3),
      seed: rand(0, 6.28),
      spin: rand(-0.9, 0.9),
      crystal: layer.front && Math.random() < 0.45,
    };
  }

  function wanted() {
    const area = clamp((W * H) / (1440 * 900), 0.28, 1.35);
    return Math.round(max * area * sky.density * quality * (calm.matches ? 0.25 : 1));
  }

  function balance() {
    const n = wanted();
    if (flakes.length > n) flakes.length = n;
    while (flakes.length < n) {
      let pick = Math.random();
      let layer = LAYERS[0];
      for (const l of LAYERS) {
        if (pick < l.share) {
          layer = l;
          break;
        }
        pick -= l.share;
      }
      flakes.push(makeFlake(layer, true));
    }
  }

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, W < 700 ? 1.25 : 1.5);
    for (const c of [back, front]) {
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
      c.style.width = `${W}px`;
      c.style.height = `${H}px`;
    }
    bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    collect();
    balance();
  }

  // Find the elements that hold snow. Call refresh() after adding or removing any.
  function collect() {
    collectGrounds();
    const found = new Set(document.querySelectorAll('[data-snow]'));
    for (const el of banks.keys()) if (!found.has(el)) banks.delete(el);
    for (const el of found) {
      const rect = el.getBoundingClientRect();
      const n = Math.max(2, Math.ceil(rect.width / COL) + 1);
      const old = banks.get(el);
      if (old && old.h.length === n) continue;
      const h = new Float32Array(n);
      if (old) for (let i = 0; i < n; i++) h[i] = old.h[Math.floor((i / n) * old.h.length)];
      banks.set(el, { h, max: Number(el.dataset.snow) || 13, seed: rand(0, 100), rect, area: areaOf(el), on: false });
    }
    watchAreas();
  }

  // Runs with collect(), so a new section only needs its data-ground attribute.
  function collectGrounds() {
    grounds = [...document.querySelectorAll('[data-ground]')]
      .filter((el) => GROUNDS[el.dataset.ground])
      .map((el) => ({ el, ...GROUNDS[el.dataset.ground], top: 0, bottom: 0 }));
    document.documentElement.dataset.snowOn = 'true';
  }

  function drawGrounds() {
    for (const g of grounds) {
      g.on = near.has(g.el);
      if (!g.on) continue;
      const rect = g.el.getBoundingClientRect();
      g.top = rect.top;
      g.bottom = rect.bottom;
      if (rect.bottom < -60 || rect.top > H + 60) continue;
      bctx.fillStyle = g.fill;
      bctx.beginPath();
      bctx.moveTo(0, Math.min(H + 5, rect.bottom));
      bctx.lineTo(0, rect.top);
      // a drifted edge instead of a straight cut
      for (let x = 0; x <= W + 24; x += 24) {
        const u = x / 210;
        bctx.lineTo(x, rect.top - 22 - 15 * Math.sin(u + 1.3) - 9 * Math.sin(u * 2.3) - 4 * Math.sin(u * 5.1));
      }
      bctx.lineTo(W, Math.min(H + 5, rect.bottom));
      bctx.closePath();
      bctx.fill();
    }
  }

  const overPale = (y) => {
    for (const g of grounds) if (g.on && g.pale && y > g.top - 20 && y < g.bottom - 20) return true;
    return false;
  };

  function puff(x, y, vx, vy) {
    if (puffs.length > 140) return;
    puffs.push({ x, y, vx, vy, r: rand(0.8, 2.4), life: 1 });
  }

  // The profile a bank settles towards. It only depends on the width, so it is worked out once.
  function shape(b, n, width) {
    b.shapedFor = width;
    b.tops = new Float32Array(n);
    b.lumps = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const edge = Math.min(1, Math.min(u, 1 - u) * (width / 26));
      const lump = 0.66 + 0.24 * Math.sin(i * 0.11 + b.seed) + 0.1 * Math.sin(i * 0.37 + b.seed * 2);
      b.lumps[i] = lump;
      b.tops[i] = b.max * lump * Math.sqrt(edge);
    }
  }

  function stepBanks(dt, speed) {
    const shake = !calm.matches && speed > 1900 ? (speed - 1900) / 2600 : 0;
    for (const [el, b] of banks) {
      b.on = near.has(b.area);
      if (!b.on) continue;
      const rect = el.getBoundingClientRect();
      b.rect = rect;
      if (rect.bottom < -40 || rect.top > H + 40 || rect.width === 0) continue;
      const { h } = b;
      const n = h.length;
      // slow steady settling with an uneven, fixed profile so banks never look flat
      const grow = 0.5 * sky.settle * dt;
      if (b.shapedFor !== rect.width) shape(b, n, rect.width);
      const { tops, lumps } = b;
      for (let i = 0; i < n; i++) {
        const top = tops[i];
        if (h[i] < top) h[i] = Math.min(top, h[i] + grow * (0.5 + lumps[i]));
        else if (h[i] > top) h[i] += (top - h[i]) * Math.min(1, dt * 0.5);
        if (shake > 0 && h[i] > 1.5 && Math.random() < shake * dt * 5) {
          h[i] *= 0.35;
          if (i % 3 === 0) puff(rect.left + i * COL, rect.top - h[i], rand(-60, 60), rand(-90, -10));
        }
      }
      // pointer brush
      if (pointer.y > rect.top - b.max - 16 && pointer.y < rect.top + 12) {
        const c = Math.round((pointer.x - rect.left) / COL);
        for (let i = c - 5; i <= c + 5; i++) {
          if (i < 0 || i >= n || h[i] < 0.8) continue;
          h[i] *= 0.45;
          if (Math.random() < 0.5) puff(rect.left + i * COL, rect.top - h[i], pointer.vx * 0.25 + rand(-40, 40), rand(-110, -30));
        }
      }
      // let steep edges slide so the surface stays round
      for (let i = 1; i < n; i++) {
        const d = h[i] - h[i - 1];
        if (d > 2.2) {
          h[i] -= (d - 2.2) * 0.25;
          h[i - 1] += (d - 2.2) * 0.25;
        } else if (d < -2.2) {
          h[i] -= (d + 2.2) * 0.25;
          h[i - 1] += (d + 2.2) * 0.25;
        }
      }
    }
  }

  function land(f) {
    for (const b of banks.values()) {
      if (!b.on) continue;
      const { rect, h } = b;
      if (rect.top < 0 || rect.top > H || f.x < rect.left || f.x > rect.right) continue;
      const i = clamp(Math.round((f.x - rect.left) / COL), 0, h.length - 1);
      const surface = rect.top - h[i];
      if (f.y >= surface && f.y < surface + 16) {
        for (let k = -2; k <= 2; k++) {
          const j = i + k;
          if (j >= 0 && j < h.length) h[j] = Math.min(b.max * 1.35, h[j] + f.r * 0.22 * (1 - Math.abs(k) / 3));
        }
        return true;
      }
    }
    return false;
  }

  function drawBanks() {
    for (const { rect, h, on } of banks.values()) {
      if (!on || rect.bottom < -40 || rect.top > H + 40 || rect.right < 0 || rect.left > W || rect.width === 0) continue;
      const n = h.length;
      const w = rect.width / (n - 1);
      const trace = (lift) => {
        fctx.beginPath();
        fctx.moveTo(rect.left, rect.top + 1.5);
        for (let i = 0; i < n - 1; i++) {
          const x = rect.left + i * w;
          const y = rect.top - h[i] * lift;
          const y2 = rect.top - h[i + 1] * lift;
          if (i === 0) fctx.lineTo(x, y);
          fctx.quadraticCurveTo(x, y, x + w / 2, (y + y2) / 2);
        }
        fctx.lineTo(rect.right, rect.top + 1.5);
        fctx.closePath();
      };
      fctx.fillStyle = `rgb(${rgb})`;
      trace(1);
      fctx.fill();
      // cool shade along the base, taken from the logo's grey facets
      fctx.fillStyle = 'rgba(175,190,194,.5)';
      trace(0.36);
      fctx.fill();
    }
  }

  function frame(now) {
    if (dead) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    clock += dt;

    // drop quality when frames stay slow, win it back when they stay quick
    slow = clamp(slow + (dt > 0.024 ? 1 : -0.25), 0, 90);
    if (slow >= 90 && quality > 0.35) {
      quality -= 0.15;
      slow = 0;
    } else if (slow === 0 && quality < 1 && Math.random() < 0.002) quality = Math.min(1, quality + 0.1);

    for (const k of ['density', 'speed', 'wind', 'settle']) sky[k] += (target[k] - sky[k]) * Math.min(1, dt * 0.7);

    const y = window.scrollY;
    const moved = y - lastScroll;
    lastScroll = y;
    gust += (moved / Math.max(dt, 0.008) - gust) * Math.min(1, dt * 7);
    const speed = Math.abs(gust);
    const energy = calm.matches ? 0 : clamp(speed / 3200, 0, 1);

    balance();
    stepBanks(dt, speed);

    bctx.clearRect(0, 0, W, H);
    fctx.clearRect(0, 0, W, H);
    drawGrounds();

    const breeze = sky.wind * (Math.sin(clock * 0.21) + 0.6 * Math.sin(clock * 0.53 + 2)) + clamp(gust * 0.05, -160, 160);
    const nudge = calm.matches ? 0 : clamp(moved, -160, 160);

    let backLine = '';
    let frontLine = '';
    bctx.lineCap = fctx.lineCap = 'round';
    for (let i = 0; i < flakes.length; i++) {
      const f = flakes[i];
      const { layer } = f;
      const k = 0.35 + layer.follow;
      const vx = breeze * k + Math.sin(clock * f.beat + f.seed) * f.sway;
      const vy = f.v * sky.speed;
      f.x += vx * dt;
      f.y += vy * dt - nudge * layer.follow;
      if (f.x < -70) f.x = W + 60;
      else if (f.x > W + 70) f.x = -60;
      if (f.y > H + 30) {
        f.y = rand(-40, -8);
        f.x = rand(-60, W + 60);
      } else if (f.y < -70) f.y = H + rand(5, 25);
      if (layer.front && vy * dt > 0 && land(f)) {
        f.y = rand(-60, -10);
        f.x = rand(-60, W + 60);
        continue;
      }

      const ctx = layer.front ? fctx : bctx;
      const pale = overPale(f.y);
      const streak = energy * layer.follow * 74;
      if (streak > 5) {
        // setting a colour costs more than drawing the line, so only when it changes
        const line = pale ? SLATE_LINE : WHITE_LINE;
        if (line !== (layer.front ? frontLine : backLine)) {
          ctx.strokeStyle = line;
          if (layer.front) frontLine = line;
          else backLine = line;
        }
        ctx.lineWidth = Math.max(0.8, f.r * 0.7);
        ctx.globalAlpha = layer.alpha * 0.7;
        ctx.beginPath();
        ctx.moveTo(f.x, f.y);
        ctx.lineTo(f.x - vx * 0.05, f.y + Math.sign(gust) * streak);
        ctx.stroke();
      } else if (f.crystal) {
        const s = f.r * 2.5;
        ctx.globalAlpha = layer.alpha;
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(f.seed + clock * f.spin);
        ctx.drawImage(pale ? crispSlate : crisp, -s / 2, -s / 2, s, s);
        ctx.restore();
      } else {
        const s = f.r * 2.4;
        ctx.globalAlpha = layer.alpha;
        ctx.drawImage(pale ? softSlate : soft, f.x - s / 2, f.y - s / 2, s, s);
      }
    }

    fctx.globalAlpha = 1;
    drawBanks();

    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i];
      p.life -= dt * 1.1;
      if (p.life <= 0) {
        puffs.splice(i, 1);
        continue;
      }
      p.vy += 240 * dt;
      p.x += (p.vx + breeze * 0.3) * dt;
      p.y += p.vy * dt;
      fctx.globalAlpha = p.life * 0.9;
      fctx.drawImage(overPale(p.y) ? softSlate : soft, p.x - p.r * 1.5, p.y - p.r * 1.5, p.r * 3, p.r * 3);
    }
    fctx.globalAlpha = 1;
    bctx.globalAlpha = 1;

    // Last, so the measuring above never waits for a restyle, and only for a change that shows.
    const step = Math.round(energy * 40) / 40;
    if (Math.abs(energy - shownGust) > 0.02 || (step === 0 && shownGust !== 0)) {
      shownGust = step;
      document.documentElement.style.setProperty('--gust', step.toFixed(3));
    }
  }

  function run() {
    cancelAnimationFrame(raf);
    if (paused || dead || document.hidden) return;
    last = performance.now();
    lastScroll = window.scrollY;
    raf = requestAnimationFrame(frame);
  }

  const onMove = (e) => {
    pointer.vx = clamp((e.clientX - pointer.x) * 30, -400, 400);
    pointer.x = e.clientX;
    pointer.y = e.clientY;
  };
  const onLeave = () => {
    pointer.x = pointer.y = -999;
  };

  const watch = new ResizeObserver(() => collect());
  watch.observe(document.body);
  window.addEventListener('resize', resize);
  window.addEventListener('pointermove', onMove, { passive: true });
  document.addEventListener('pointerleave', onLeave);
  document.addEventListener('visibilitychange', run);

  resize();
  run();

  return {
    /** 'thaw' | 'frost' | 'deep' */
    setWeather(name) {
      if (WEATHER[name]) target = WEATHER[name];
    },
    /** Pause button for people who want stillness. Settled snow stays on screen. */
    setPaused(on) {
      paused = on;
      run();
    },
    /** Call after the page adds or removes [data-snow] elements. */
    refresh: collect,
    /** A burst of loose snow, for example when a card lands. */
    burst(x, y, count = 26) {
      for (let i = 0; i < count; i++) puff(x + rand(-30, 30), y, rand(-190, 190), rand(-210, -20));
    },
    destroy() {
      dead = true;
      cancelAnimationFrame(raf);
      watch.disconnect();
      nearby.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', run);
      document.documentElement.style.removeProperty('--gust');
      delete document.documentElement.dataset.snowOn;
    },
  };
}
