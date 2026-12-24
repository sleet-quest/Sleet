'use client';
import { createContext, useContext, useEffect, useRef } from 'react';
import Crystal from '../Crystal';
import { lerp } from '../../lib/motion';
import { useScene } from '../../lib/use-scene';
import s from './CrystalLayer.module.css';

const PARTS = ['main', 'left', 'right', 'base'];
const rest = () => Object.fromEntries(PARTS.map((name) => [name, { x: 0, y: 0, scale: 1, mix: 0 }]));
const start = () => ({
  pose: { current: { x: 0, y: 0, unit: 1, open: 0, still: 0, parts: rest() } }, // what the crystal draws
  move() {}, // move(rail) lends the canvas to another scene's rail, move(null) takes it home
  still2d() {},
  place() {}, // place({ x, y, unit, open, still }) poses the whole mark while it is lent
  open: 0, // written by the hero
  away: 0, // written by the hero: px it has moved up out of its place
  gone: false, // written by the hero: it has left the window
  slot: { x: 0, y: 0, unit: 0 }, // where the hero wants the closed mark, px from its top left
  near: false, // written by the shards: their section is in the window, so the mark is theirs
  hang: { x: 0, y: 0, unit: 0 }, // where the opened mark hangs before its pieces drop
  still: 0,
  parts: rest(),
});

const Fall = createContext(null);
/** A ref the scenes write to; the layer turns it into one pose for the single crystal canvas. */
export const useFall = () => useContext(Fall);

export function FallProvider({ children }) {
  const fall = useRef(null);
  fall.current ??= start();
  return <Fall.Provider value={fall}>{children}</Fall.Provider>;
}

/**
 * One sticky crystal behind the hero and the shards, and out of the way of what stands between them. The ending borrows the same canvas,
 * so the page never holds a second WebGL context.
 */
export default function CrystalLayer({ children }) {
  const root = useRef(null);
  const home = useRef(null);
  const layer = useRef(null);
  const shown = useRef(true);
  const fall = useFall();

  useEffect(() => {
    const f = fall.current;
    const el = layer.current;
    const rail = home.current;
    f.move = (to) => {
      const next = to ?? rail;
      if (el.parentElement === next) return;
      next.append(el);
      shown.current = true;
      el.style.display = '';
      el.toggleAttribute('data-lent', Boolean(to));
    };
    // the still picture, for browsers without WebGL and until it is ready
    f.still2d = ({ x, y, unit }) => {
      el.style.setProperty('--x', `${x.toFixed(1)}px`);
      el.style.setProperty('--y', `${y.toFixed(1)}px`);
      el.style.setProperty('--unit', `${unit.toFixed(1)}px`);
    };
    f.place = (spot) => {
      Object.assign(f.pose.current, spot);
      for (const name of PARTS) f.pose.current.parts[name].mix = 0;
      f.still2d(spot);
    };
    return () => f.move(null); // React must find the layer where it put it
  }, [fall]);

  // Children mount first, so this draws after them in every frame.
  useScene(root, {
    draw(_, { bottom, vh, calm }) {
      const f = fall.current;
      if (layer.current.parentElement !== home.current) return; // lent to the ending
      const q = f.pose.current;
      const box = Math.min(0, bottom - vh); // the layer leaves with the last scene
      const { near } = f;
      const show = near || !f.gone;
      if (show !== shown.current) {
        shown.current = show;
        layer.current.style.display = show ? '' : 'none'; // nothing is drawn while neither is in the window
      }
      q.x = near ? f.hang.x : f.slot.x;
      q.y = near ? f.hang.y - box : f.slot.y + f.away;
      q.unit = Math.max(1, near ? f.hang.unit : f.slot.unit * lerp(1, 0.8, f.open));
      q.open = near ? 1 : f.open;
      if (!layer.current.firstElementChild.dataset.ready) {
        layer.current.toggleAttribute('data-lent', near || f.away < 0);
        f.still2d(q);
      }
      const away = calm && !near; // without pinning the pieces are either in the hero or on the panels
      q.still = away ? 0 : f.still;
      for (const name of PARTS) {
        Object.assign(q.parts[name], f.parts[name]);
        q.parts[name].y -= box;
        if (away) q.parts[name].mix = 0;
      }
    },
  });

  return (
    <div ref={root} className={s.root}>
      <div ref={home} className={s.rail}>
        <div ref={layer} className={s.layer}>
          <Crystal pose={fall.current.pose} className={s.crystal} />
        </div>
      </div>
      {children}
    </div>
  );
}
