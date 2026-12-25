'use client';
import { useRef } from 'react';
import { clamp } from '../../lib/motion';
import { useScene } from '../../lib/use-scene';
import Backdrop from '../Backdrop';
import s from './FooterBackdrop.module.css';

const load = () => import('../../lib/stage/sleeper');

/** The snowed-in robot under the last line of the page. It wakes as it comes into the window. */
export default function FooterBackdrop() {
  const root = useRef(null);
  const state = useRef({ awake: 0, held: false });
  useScene(root, { draw(_, { top, bottom, vh }) { state.current.awake = clamp(((vh - top) / (bottom - top) - 0.35) / 0.5); } });
  return (
    <div ref={root} className={s.root}>
      <Backdrop className={s.view} load={load} state={state} still="/robot-sleeper.webp" />
    </div>
  );
}
