'use client';
import { createContext, useContext, useRef } from 'react';
import Crystal from '../Crystal';
import { lerp, smooth } from '../../lib/motion';
import { useScene } from '../../lib/use-scene';
import s from './CrystalLayer.module.css';

const PARTS = ['main', 'left', 'right', 'base'];
const start = () => ({
  open: 0, // written by the hero
  slot: { x: 0, y: 0, unit: 0 }, // where the hero wants the closed mark, px from its top left
  left: 0, // written by the hero: 1 once it has scrolled away
  near: 0, // written by the shards: 0 is the hero's place, 1 is theirs
  hang: { x: 0, y: 0, unit: 0 }, // where the opened mark hangs before its pieces drop
  still: 0,
  parts: Object.fromEntries(PARTS.map((name) => [name, { x: 0, y: 0, scale: 1, mix: 0 }])),
});

const Fall = createContext(null);
/** A ref the scenes write to; the layer turns it into one pose for the single crystal canvas. */
export const useFall = () => useContext(Fall);

/** One sticky crystal behind the hero, the wind line and the shards. */
export default function CrystalLayer({ children }) {
  const root = useRef(null);
  const layer = useRef(null);
  const fall = useRef(start());
  const pose = useRef({ x: 0, y: 0, unit: 1, ...start() });

  // Children mount first, so this draws after them in every frame.
  useScene(root, {
    draw(_, { top, bottom, vh, calm }) {
      const f = fall.current;
      const q = pose.current;
      const box = Math.min(0, bottom - vh); // the layer leaves with the last scene
      const near = calm ? Number(f.near > 0) : smooth(f.near);
      const slotY = f.slot.y + (calm ? top : 0); // without pinning the mark leaves with the hero
      q.x = lerp(f.slot.x, f.hang.x, near);
      q.y = lerp(slotY, f.hang.y - box, near);
      q.unit = Math.max(1, lerp(f.slot.unit * lerp(1, 0.8, f.open), f.hang.unit, near));
      q.open = f.open;
      const away = calm && !near; // without pinning the pieces are either in the hero or on the panels
      q.still = away ? 0 : f.still;
      // on phones copy scrolls straight across the crystal, so it steps back until the shards arrive
      const back = calm || window.innerWidth > 820 ? 0 : smooth(f.left) * (1 - smooth((f.near - 0.7) / 0.3));
      layer.current.style.opacity = (1 - back * 0.78).toFixed(3);
      for (const name of PARTS) {
        Object.assign(q.parts[name], f.parts[name]);
        q.parts[name].y -= box;
        if (away) q.parts[name].mix = 0;
      }
    },
  });

  return (
    <Fall.Provider value={fall}>
      <div ref={root} className={s.root}>
        <div className={s.rail}>
          <div ref={layer} className={s.layer}>
            <Crystal pose={pose} className={s.crystal} />
          </div>
        </div>
        {children}
      </div>
    </Fall.Provider>
  );
}
