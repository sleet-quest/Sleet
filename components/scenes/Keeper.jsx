'use client';
import { useRef } from 'react';
import { useScene } from '../../lib/use-scene';
import Backdrop from '../Backdrop';
import Rise from '../Rise';
import s from './Keeper.module.css';

const load = () => import('../../lib/stage/keeper');

/** The middle of the page: one full window for the robot that holds the crystal. */
export default function Keeper() {
  const root = useRef(null);
  const state = useRef({ at: 0, held: false });
  useScene(root, { draw(progress, { calm }) { state.current.at = calm ? 0 : progress; } });
  return (
    <section ref={root} className={s.track} aria-labelledby="keeper-title">
      <div className={s.stage}>
        <Backdrop className={s.view} load={load} state={state} still="/robot-keeper.webp" />
        <div className={s.copy}>
          <Rise as="h2" id="keeper-title" className={s.title} lines={['The agent holds a limit.', 'You hold the keys.']} />
        </div>
      </div>
    </section>
  );
}
