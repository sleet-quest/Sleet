'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { clamp } from '../../lib/motion';
import { chainStill } from '../../lib/stage/chain';
import { useScene } from '../../lib/use-scene';
import Rise from '../Rise';
import Scene3D, { Still } from '../Scene3D';
import s from './Chain.module.css';

const STILL = [1240, 430];
const load = () => import('../../lib/stage/chain');

/** Why an edited record is noticed: four calls in a row, each holding the hash of the one before it. */
export default function Chain() {
  const [broken, setBroken] = useState(false);
  const box = useRef(null);
  const state = useRef({ at: 0, broken: false });
  useEffect(() => { state.current.broken = broken; }, [broken]);
  useScene(box, {
    // from when most of the picture is in the window until it starts to leave
    draw(progress, { calm }) { state.current.at = calm ? 1 : clamp((progress - 0.22) / 0.42); },
  });
  const paths = useMemo(() => chainStill(broken, ...STILL), [broken]);

  return (
    <Rise className={s.chain} delay={180}>
      <div className={s.panel} data-snow="14">
        <div ref={box}>
          <Scene3D
            className={s.view} state={state} load={load}
            label={broken
              ? 'Four blocks of ice in a chain. Block 2 is cracked and the copper links after it stand open.'
              : 'Four blocks of ice hanging in a chain, joined by closed copper links.'}
          >
            <Still paths={paths} w={STILL[0]} h={STILL[1]} />
          </Scene3D>
        </div>
        <div className={s.foot}>
          <p role="status">
            {broken
              ? 'Block 2 was changed, so its hash is no longer the one block 3 holds. Every link after it opens, and anyone who checks the record sees where.'
              : 'Each block is one call. It holds the hash of the call before it, so the four stay joined only while nobody edits one.'}
          </p>
          <div className={s.act}>
            <span>Example</span>
            <button type="button" className={s.button} onClick={() => setBroken(!broken)}>{broken ? 'Reset' : 'Change block 2'}</button>
          </div>
        </div>
      </div>
    </Rise>
  );
}
