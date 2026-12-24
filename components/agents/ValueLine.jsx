'use client';
import { useState } from 'react';
import { percent } from '../../lib/record';
import { localTime } from '../../lib/vault/words';
import s from './agents.module.css';

const W = 1000;
const H = 300;
const utc = (seconds) => localTime(seconds, 'en-GB', 'UTC');
const change = (v) => (v === null ? 'no price' : percent(Math.round((v - 1) * 10_000)));

/** Two to five round steps that cover the lines. */
function steps(low, high) {
  const raw = (high - low) / 5;
  const ten = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * ten).find((m) => m >= raw);
  const list = [];
  for (let i = Math.ceil(low / step); i * step <= high; i++) list.push(i * step);
  return list;
}

/** Two lines from 1 at the first hour, the agent against the S&P 500 if not said otherwise. `hours`: [seconds, first, second]. */
export default function ValueLine({ hours, names = ['This agent', 'S&P 500'], title = 'Value', against = ', against the S&P 500' }) {
  const [at, setAt] = useState(null);
  const all = hours.flatMap(([, value, index]) => (index === null ? [value] : [value, index]));
  const room = Math.max((Math.max(...all) - Math.min(...all)) * 0.12, 0.001);
  const low = Math.min(...all) - room;
  const high = Math.max(...all) + room;
  const x = (i) => (i / (hours.length - 1)) * W;
  const y = (v) => H - ((v - low) / (high - low)) * H;
  const path = (column) => {
    let pen = 'M';
    return hours.map((h, i) => {
      if (h[column] === null) { pen = 'M'; return ''; }
      const part = `${pen}${x(i).toFixed(1)} ${y(h[column]).toFixed(1)}`;
      pen = 'L';
      return part;
    }).join('');
  };
  const last = hours.length - 1;
  const shown = hours[at ?? last];
  const move = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    setAt(Math.max(0, Math.min(last, Math.round(((e.clientX - box.left) / box.width) * last))));
  };
  const key = (e) => {
    const by = { ArrowLeft: -1, ArrowRight: 1, PageDown: -24, PageUp: 24 }[e.key];
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? last : by ? Math.max(0, Math.min(last, (at ?? last) + by)) : null;
    if (to === null) return;
    e.preventDefault();
    setAt(to);
  };
  return (
    <figure className={s.chart}>
      <figcaption>{title} since {utc(hours[0][0])}, hour by hour{against}</figcaption>
      <dl className={s.legend}>
        <div><dt><i className={s.agentKey} />{names[0]}</dt><dd>{change(shown[1])}</dd></div>
        <div><dt><i className={s.indexKey} />{names[1]}</dt><dd>{change(shown[2])}</dd></div>
        <div><dt>Hour</dt><dd>{utc(shown[0])}</dd></div>
      </dl>
      <div
        className={s.plot} role="slider" tabIndex={0} aria-label="Hour on the value line" aria-valuemin={0} aria-valuemax={last} aria-valuenow={at ?? last}
        aria-valuetext={`${utc(shown[0])}: ${names[0]} ${change(shown[1])}, ${names[1]} ${change(shown[2])}`}
        onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)} onKeyDown={key} onBlur={() => setAt(null)}
      >
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          {steps(low - 1, high - 1).map((v) => <line key={v} className={s.grid} x1="0" x2={W} y1={y(v + 1)} y2={y(v + 1)} />)}
          <path className={s.agentLine} d={path(1)} />
          <path className={s.indexLine} d={path(2)} />
          {at !== null && <line className={s.cross} x1={x(at)} x2={x(at)} y1="0" y2={H} />}
        </svg>
        {steps(low - 1, high - 1).map((v) => <span key={v} aria-hidden="true" style={{ top: `${(y(v + 1) / H) * 100}%` }}>{Number((v * 100).toFixed(3))}%</span>)}
      </div>
    </figure>
  );
}
