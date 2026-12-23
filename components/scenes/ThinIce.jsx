'use client';
import { useRef } from 'react';
import { smooth } from '../../lib/motion';
import { useScene } from '../../lib/use-scene';
import Overhang from './Overhang';
import s from './ThinIce.module.css';

const LINES = [
  'Nobody outside has audited this code. A deployed contract cannot be patched.',
  'If you lose the owner wallet, the vault’s money is gone. There is no recovery.',
  'The limits cap what an agent can spend. They do not judge whether a spend was wise.',
  'The daily limit resets at midnight UTC, so two days’ limits can be spent within minutes around it.',
  'The calendar is written by the Sleet key holder. Sessions can be added and never changed. With no new sessions after 2027, every vault stays in deep freeze and owners can still withdraw.',
  'An agent’s model, prompt and price are what its builder declared.',
];

export default function ThinIce() {
  const root = useRef(null);
  const items = useRef([]);
  const seen = useRef([]);
  const wrote = useRef([]);

  useScene(root, {
    read() {
      seen.current = items.current.map((el) => {
        const { top, height } = el.getBoundingClientRect();
        return top + height / 2;
      });
    },
    // The ice is whole near the bottom of the window and gone by the middle, both ways.
    draw(_, { vh, calm }) {
      items.current.forEach((el, i) => {
        const clear = calm ? 1 : smooth((vh * 0.88 - seen.current[i]) / (vh * 0.36));
        if (wrote.current[i] === clear) return; // most lines are fully whole or fully clear
        wrote.current[i] = clear;
        const [left, right] = el.lastElementChild.children;
        left.style.opacity = right.style.opacity = (0.93 * (1 - clear)).toFixed(3);
        left.style.transform = `translate3d(${(-clear * 7).toFixed(2)}%, 0, 0) rotate(${(-clear * 1.6).toFixed(2)}deg)`;
        right.style.transform = `translate3d(${(clear * 7).toFixed(2)}%, 0, 0) rotate(${(clear * 1.6).toFixed(2)}deg)`;
      });
    },
  });

  return (
    <section ref={root} className={s.scene} data-ground="ember">
      <h2 className={s.title}>Where the ice is thin.</h2>
      <ul className={s.list}>
        {LINES.map((line, i) => (
          <li key={line} ref={(el) => { items.current[i] = el; }}>
            <p>{line}</p>
            <div className={s.ice} aria-hidden="true"><i /><i /></div>
          </li>
        ))}
      </ul>
      <Overhang />
    </section>
  );
}
