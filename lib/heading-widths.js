// A heading narrows with the wind by changing font-stretch. The first time the browser meets a width it
// has to build those letters, which can take several frames; after that it is quick. So hidden copies of
// each heading, one for every width, are laid out while the page is quiet, before a scroll needs them.
// Headings on the first screen come first; the rest wait for the first sign that somebody is about to scroll.
// They stay in the page: the browser drops letters that nothing uses any more.

const QUIET = 200; // ms without scrolling before the work goes on
const SIGNS = ['scroll', 'wheel', 'touchstart', 'pointermove', 'keydown'];
const all = new Set();
const jobs = new Set(); // the headings that still have widths to build
let queued = false;
let scrolled = 0;
let listening = false;
let resized = 0;
let awake = false; // somebody has touched the page

const idle = (fn) => (window.requestIdleCallback ? window.requestIdleCallback(fn, { timeout: 1000 }) : setTimeout(fn, 30));

const pick = () => [...jobs].find((job) => awake || job.first);

function next() {
  if (queued || !pick()) return;
  queued = true;
  idle(work);
}

function work() {
  queued = false;
  const job = pick();
  if (!job) return;
  if (document.hidden || performance.now() - scrolled < QUIET) {
    queued = true;
    setTimeout(work, QUIET);
    return;
  }
  job.step();
  next();
}

function restart() {
  for (const job of all) job.begin();
  next();
}

function listen() {
  if (listening) return;
  listening = true;
  window.addEventListener('scroll', () => { scrolled = performance.now(); }, { passive: true });
  const wake = () => {
    awake = true;
    for (const type of SIGNS) window.removeEventListener(type, wake);
    next();
  };
  for (const type of SIGNS) window.addEventListener(type, wake, { passive: true });
  window.addEventListener('resize', () => {
    clearTimeout(resized);
    resized = setTimeout(restart, 300); // the headings are sized by the window, so the letters are new
  });
}

/** `ready` is the strongest gust, 0 to 1, whose letters exist. The heading should not go past it yet. */
export function prepareWidths(heading, stepSize) {
  const last = Math.round(1 / stepSize);
  let holder = null;
  let at = 0;
  const clear = () => {
    holder?.remove();
    holder = null;
  };
  const job = {
    ready: 0,
    first: false,
    begin() {
      clear();
      at = 0;
      job.ready = 0;
      job.first = heading.getBoundingClientRect().top < window.innerHeight;
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) jobs.add(job);
    },
    step() {
      if (!holder) {
        holder = document.createElement('div');
        holder.setAttribute('aria-hidden', 'true');
        holder.style.cssText = `position:absolute;top:0;left:0;width:${heading.offsetWidth}px;height:1px;visibility:hidden;contain:strict;pointer-events:none`;
        heading.parentElement.append(holder);
      }
      at += 1;
      const copy = heading.cloneNode(true);
      copy.removeAttribute('id');
      copy.style.position = 'absolute';
      copy.style.width = '100%';
      copy.style.setProperty('--gust', (at * stepSize).toFixed(2));
      holder.append(copy);
      copy.getBoundingClientRect(); // lays out the copy, which builds the letters
      job.ready = at / last;
      if (at === last) jobs.delete(job);
    },
    stop() {
      clear();
      jobs.delete(job);
      all.delete(job);
    },
  };
  listen();
  all.add(job);
  document.fonts.ready.then(() => {
    if (!all.has(job)) return;
    job.begin();
    next();
  });
  return job;
}
