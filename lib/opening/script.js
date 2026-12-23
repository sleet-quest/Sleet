// Runs inline in <head>, before the first paint. It decides whether the opening plays and owns
// the one switch everything else follows: data-opening on <html>.
//   wait   plain frost colour from globals.css, the canvas is not ready yet
//   play   the canvas covers the page
//   fall   the shards are dropping and the page can be clicked
//   (none) finished, skipped, or never played
// Removing the attribute always uncovers the page, so the timers below work even if the
// rest of our JavaScript never arrives.
export const OPENING_KEY = 'sleet-opening';

function boot(key) {
  const root = document.documentElement;
  try {
    if (location.pathname !== '/') return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (sessionStorage.getItem(key)) return;
  } catch {
    return; // without storage we cannot promise "once", so do not play
  }
  const skips = ['pointerdown', 'keydown', 'touchstart', 'wheel', 'scroll'];
  const end = () => {
    root.removeAttribute('data-opening');
    for (const type of skips) removeEventListener(type, skip, true);
  };
  const skip = () => {
    try { sessionStorage.setItem(key, '1'); } catch {}
    end();
  };
  root.setAttribute('data-opening', 'wait');
  for (const type of skips) addEventListener(type, skip, { capture: true, passive: true });
  // a slow connection gets the page, not a longer wait
  setTimeout(() => { if (root.getAttribute('data-opening') === 'wait') end(); }, 2000);
  setTimeout(end, 4000);
}

export const openingScript = `(${boot.toString()})(${JSON.stringify(OPENING_KEY)})`;
