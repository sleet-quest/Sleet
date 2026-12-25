'use client';
import { useRef } from 'react';
import { useScene } from '../../lib/use-scene';
import Backdrop from '../Backdrop';
import s from './HeroBackdrop.module.css';

const load = () => import('../../lib/stage/walker');

/** The robot that walks out of the valley, behind the hero's words. */
export default function HeroBackdrop() {
  const root = useRef(null);
  const state = useRef({ at: 0, held: false });
  useScene(root, { draw(progress, { calm }) { state.current.at = calm ? 0 : progress; } });
  return (
    <div ref={root} className={s.track}>
      <Backdrop className={s.view} load={load} state={state} still="/robot-walker.webp" />
    </div>
  );
}
