'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { pageOf } from '../../lib/console/functions';
import app from '../app/app.module.css';
import s from './Deck.module.css';

const FINE = '(pointer: fine)'; // on a phone the keyboard would jump up over the card

/**
 * A form as cards, one question at a time. `cards` are { id, title, problem, body }; the last one usually holds the button that signs.
 * "Continue" says what is wrong instead of being dead, and a card further on can only be reached through the ones before it.
 */
export default function Deck({ cards }) {
  const [at, setAt] = useState(0);
  const [asked, setAsked] = useState(false); // Continue was pressed while something was wrong
  const [way, setWay] = useState(null); // 'on' or 'back', for the movement
  const box = useRef(null);
  // a card before this one that has become wrong again takes the visitor back to it
  const wrong = cards.findIndex((c) => c.problem);
  const now = Math.min(at, wrong < 0 ? cards.length - 1 : wrong);
  const card = cards[now];
  const last = now === cards.length - 1;

  useEffect(() => {
    if (!way) return;
    const field = window.matchMedia(FINE).matches && box.current.querySelector('input, textarea, select');
    (field || box.current.querySelector('h3')).focus({ preventScroll: true });
  }, [now, way]);

  const go = (step) => {
    setAsked(false);
    setWay(step > 0 ? 'on' : 'back');
    setAt(now + step);
  };
  const on = (e) => {
    e.preventDefault();
    if (last) return;
    if (card.problem) setAsked(true);
    else go(1);
  };
  return (
    <form className={s.deck} onSubmit={on} noValidate>
      <ol className={s.dots} aria-hidden="true">{cards.map((c, i) => <li key={c.id} data-on={i <= now || undefined} />)}</ol>
      <div key={card.id} ref={box} className={s.card} data-way={way}>
        <h3 tabIndex={-1}>{card.title}<small>{now + 1} of {cards.length}</small></h3>
        <div className={s.body}>{card.body}</div>
      </div>
      {(now > 0 || !last) && (
        <div className={s.foot}>
          {now > 0 && <button type="button" className={app.outline} onClick={() => go(-1)}>Back</button>}
          {!last && <button type="submit" className={app.solid}>Continue</button>}
          <p role="status">{asked && card.problem}</p>
        </div>
      )}
    </form>
  );
}

/** A long list as pages. `children(rows)` draws one. `size` is how many are on a page, or give `tall`, the px one takes, and it is measured. */
export function Pager({ list, size, tall, name, children }) {
  const [at, setAt] = useState(0);
  const [fits, setFits] = useState(1);
  const box = useRef(null);
  useEffect(() => {
    if (!tall) return undefined;
    const watch = new ResizeObserver(([e]) => setFits(Math.max(1, Math.floor(e.contentRect.height / tall))));
    watch.observe(box.current);
    return () => watch.disconnect();
  }, [tall]);
  const { now, pages, rows } = pageOf(list, at, size ?? fits);
  // rows with long words can be taller than expected: then one less stands on a page, until the window changes
  useLayoutEffect(() => {
    if (tall && fits > 1 && box.current.scrollHeight > box.current.clientHeight + 1) setFits(fits - 1);
  }, [tall, fits, rows]);
  return (
    <div className={s.pager}>
      <div ref={box} className={s.rows}>{children(rows)}</div>
      {pages > 1 && (
        <nav className={s.turn} aria-label={name}>
          <button type="button" className={app.outline} disabled={!now} onClick={() => setAt(now - 1)}>Back</button>
          <span role="status">{now + 1} of {pages}</span>
          <button type="button" className={app.outline} disabled={now === pages - 1} onClick={() => setAt(now + 1)}>More</button>
        </nav>
      )}
    </div>
  );
}
