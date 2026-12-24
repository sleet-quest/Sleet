// One WebGL context for the whole site: one renderer, one canvas, one frame loop.
// Every 3D picture registers its box here. The canvas goes to the picture that is on screen, and only that one is
// drawn. Where two meet, the lower one gets the canvas and the upper one, which is at rest by then, keeps a flat copy.

const NEAR = '60% 0px'; // how early a scene is built
const SEEN = '8% 0px'; // the canvas arrives just before its box does
const HOLD = 700; // ms a leaving picture may take to come to rest

const views = new Set();
const pointer = { x: 0, y: 0 }; // -1 to 1 from the middle of the window
let core = null; // promise of { T, gl, canvas }, or of null without WebGL
let ready = null; // the same, once it is there
let owner = null;
let raf = 0;
let last = 0;
let held = 0;
let lost = false;

const painted = () => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); });
const ratio = () => Math.min(window.devicePixelRatio || 1, window.innerWidth < 700 ? 1.25 : 1.75);

function start() {
  core ??= (async () => {
    await painted();
    const T = await import('./three.js');
    let gl;
    try {
      gl = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
    } catch {
      return null; // the still pictures are already there
    }
    gl.toneMapping = T.NoToneMapping;
    gl.debug.checkShaderErrors = process.env.NODE_ENV !== 'production'; // asking blocks the page until the GPU answers
    const canvas = gl.domElement;
    canvas.addEventListener('webglcontextlost', () => {
      if (ready?.canvas !== canvas) return; // we let it go ourselves
      lost = true;
      for (const v of views) bare(v);
    });
    canvas.addEventListener('webglcontextrestored', () => { lost = false; wake(); });
    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('visibilitychange', wake);
    ready = { T, gl, canvas };
    return ready;
  })();
  return core;
}

function stop() {
  if (views.size || !ready) return;
  const { gl, canvas } = ready;
  cancelAnimationFrame(raf);
  window.removeEventListener('pointermove', onMove);
  document.removeEventListener('visibilitychange', wake);
  canvas.remove();
  gl.dispose();
  gl.forceContextLoss();
  Object.assign(pointer, { x: 0, y: 0 });
  core = ready = owner = null;
  raf = 0;
  lost = false;
}

function onMove(e) {
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
}

/** Back to the still picture. */
function bare(v) {
  delete v.host.dataset.ready;
  v.onReady?.(false);
  v.shot?.remove();
  v.shot = null;
}

function shown(v) {
  if (v.host.dataset.ready) return;
  v.host.dataset.ready = 'true';
  v.onReady?.(true);
}

function fit(v) {
  const { gl } = ready;
  gl.setPixelRatio(ratio());
  gl.setSize(v.w, v.h, false);
  v.view.size(v.w, v.h);
}

function snap(v) {
  const { gl, canvas } = ready;
  fit(v);
  v.view.rest?.();
  v.view.frame({ dt: 0.016, gap: 0, pointer });
  gl.render(v.view.scene, v.view.camera);
  const shot = document.createElement('canvas');
  shot.width = canvas.width;
  shot.height = canvas.height;
  shot.getContext('2d').drawImage(canvas, 0, 0);
  v.shot?.remove();
  v.shot = shot;
  v.host.append(shot);
  shown(v);
}

function frame(now) {
  raf = 0;
  const live = [...views].filter((v) => v.seen && v.view && v.w && v.h);
  if (!live.length || document.hidden || lost) return;
  const { gl, canvas } = ready;
  const gap = (now - last) / 1000;
  last = now;

  let next = live.reduce((a, b) => (a.host.compareDocumentPosition(b.host) & Node.DOCUMENT_POSITION_FOLLOWING ? b : a));
  if (next !== owner && live.includes(owner) && owner.view.settled && !owner.view.settled()) {
    held ||= now;
    if (now - held < HOLD) next = owner;
  }
  let moved = next !== owner;
  if (moved) held = 0;
  for (const v of live) {
    if (v === next || v.shot) continue;
    snap(v);
    moved = true; // the canvas has the wrong size now
  }
  if (next !== owner) {
    owner = next;
    owner.host.append(canvas);
  }
  if (moved || owner.stale) fit(owner);
  owner.stale = false;
  owner.view.frame({ dt: Math.min(0.05, Math.max(0.001, gap)), gap, pointer });
  gl.render(owner.view.scene, owner.view.camera);
  if (owner.shot) {
    owner.shot.remove();
    owner.shot = null;
  }
  shown(owner);
  wake();
}

function wake() {
  if (raf || !ready || document.hidden || lost) return;
  raf = requestAnimationFrame(frame);
}

/**
 * Register a picture. `make(T)` may be async and returns
 * { scene, camera, size(w, h), frame({ dt, gap, pointer }), dispose(), settled?(), rest?() }.
 * `gap` is the real time since the last frame, so a scene can tell that nobody was watching.
 * `soon` builds it at once instead of when it comes near. Returns the function that removes and frees it.
 */
export function addView(host, make, { soon = false, onReady } = {}) {
  const v = { host, view: null, seen: false, stale: true, shot: null, w: 0, h: 0, onReady };
  let gone = false;
  let begun = false;
  views.add(v);

  const build = async () => {
    if (begun) return;
    begun = true;
    const it = await start();
    if (gone) setTimeout(stop, 0);
    if (gone || !it) return;
    const view = await make(it.T);
    if (gone) { view.dispose(); return; }
    // the still picture is showing, so the shaders can be built without holding up the page
    await it.gl.compileAsync(view.scene, view.camera).catch(() => {});
    if (gone) { view.dispose(); return; }
    v.view = view;
    wake();
  };

  const near = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    near.disconnect();
    build();
  }, { rootMargin: NEAR });
  if (soon) build();
  else near.observe(host);
  const seen = new IntersectionObserver((list) => {
    v.seen = list.at(-1).isIntersecting;
    if (!v.seen && v.shot) { v.shot.remove(); v.shot = null; }
    wake();
  }, { rootMargin: SEEN });
  seen.observe(host);
  const size = new ResizeObserver(() => {
    v.w = host.clientWidth;
    v.h = host.clientHeight;
    v.stale = true;
    if (v.shot) { v.shot.remove(); v.shot = null; }
    wake();
  });
  size.observe(host);

  return () => {
    gone = true;
    near.disconnect();
    seen.disconnect();
    size.disconnect();
    views.delete(v);
    bare(v);
    if (owner === v) {
      ready.canvas.remove();
      owner = null;
    }
    v.view?.dispose();
    setTimeout(stop, 0); // not at once: a scene that mounts in the same breath keeps the context
  };
}
