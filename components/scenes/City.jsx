'use client';
import { useEffect, useRef } from 'react';
import { lightWords } from '../../lib/city-words';
import { phaseAt } from '../../lib/market/clock';
import { clamp } from '../../lib/motion';
import { useNow } from '../../lib/use-now';
import { useScene } from '../../lib/use-scene';
import Scene3D from '../Scene3D';
import s from './City.module.css';

const STILLS = ['/city-open.webp', '/city-night.webp', '/city-weekend.webp']; // from scripts/draw-city.mjs
const load = () => import('../../lib/stage/city');

/** The frozen city over the footer. Its windows follow the New York market. `now` is the server's time, for the first paint. */
export default function City({ now: first }) {
  const now = useNow() ?? first;
  const { phase } = phaseAt(now);
  const words = lightWords(now);
  const box = useRef(null);
  const state = useRef({ at: 0, phase });
  useEffect(() => { state.current.phase = phase; }, [phase]);
  useScene(box, {
    // at the top once the whole picture has been in the window for a moment
    draw(_, { top, bottom, vh }) { state.current.at = clamp((vh - top - 40) / ((bottom - top) * 1.15)); },
  });

  return (
    <div ref={box} className={s.city}>
      <Scene3D className={s.view} state={state} load={load} label={`A city of ice towers in deep snow around a tall clock tower. ${words}`}>
        <img src={STILLS[phase]} alt="" width="1800" height="540" loading="lazy" decoding="async" />
      </Scene3D>
      <p className={s.words}>{words}</p>
      <svg className={s.drift} viewBox="0 0 1200 60" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 0H1200V30L1130 46 1052 24 968 38 871 14 780 34 694 52 588 28 497 40 402 18 310 44 214 30 118 50 52 26 0 38Z" />
      </svg>
    </div>
  );
}
