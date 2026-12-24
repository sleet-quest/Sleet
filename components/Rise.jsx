'use client';
import { useEffect, useRef } from 'react';
import s from './Rise.module.css';

const INSIDE = 0.12; // share of the element that must be in the window before it rises
const LINE = 90; // ms between two lines

// One observer for the whole page. Its box has no top edge, so what has left through the top still counts as
// seen and stays up; only what is below the window sinks, and rises again on the next way down.
let shared = null;
function observer() {
  shared ??= new IntersectionObserver((list) => {
    for (const { target, isIntersecting, intersectionRatio, boundingClientRect: { top } } of list) {
      const state = !isIntersecting ? 'down' : intersectionRatio >= INSIDE || top < 0 ? 'up' : null;
      if (state && target.dataset.state !== state) target.dataset.state = state;
    }
  }, { rootMargin: '1000000px 0px 0px 0px', threshold: [0, INSIDE] });
  return shared;
}

/**
 * Text that surfaces through an invisible waterline when it enters the window.
 * `lines` rise one after another; without it the children rise as one block. `delay` is in ms.
 * `fill` lets a panel grow to the height of its grid cell.
 * `first` is for the first screen: it rises by CSS alone, as soon as the page is painted.
 * The server sends everything in place, so nothing is hidden without JavaScript or with reduced motion,
 * and only the inner element moves, so the layout never shifts.
 */
export default function Rise({ as: Tag = 'div', lines, delay = 0, first = false, fill = false, className = '', children, ref, ...rest }) {
  const own = useRef(null);
  useEffect(() => {
    const el = own.current;
    observer().observe(el);
    return () => shared.unobserve(el);
  }, []);
  const Part = /^(p|h[1-6]|a|span|figcaption|dt)$/.test(Tag) ? 'span' : 'div';
  return (
    <Tag
      {...rest}
      ref={(el) => {
        own.current = el;
        if (typeof ref === 'function') ref(el);
        else if (ref) ref.current = el;
      }}
      className={`${s.rise} ${className}`}
      data-rise={first ? 'first' : ''}
      data-fill={fill ? '' : undefined}
    >
      {(lines ?? [children]).map((line, i) => [
        i > 0 && ' ',
        <Part key={i} className={s.clip} data-clip="">
          <Part className={s.inner} style={{ '--wait': `${delay + i * LINE}ms` }}>{line}</Part>
        </Part>,
      ])}
    </Tag>
  );
}
