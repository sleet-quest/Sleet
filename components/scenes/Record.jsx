'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { clamp } from '../../lib/motion';
import { useScene } from '../../lib/use-scene';
import s from './Record.module.css';

const HEAD = ['Name', 'Days on record', 'Net after costs', 'Worst fall', 'S&P 500, same days', 'Flakes'];
const LINES = 4; // empty ruled lines under the message

const percent = (bps) => (bps === null || bps === undefined ? 'not yet' : `${bps < 0 ? '−' : ''}${(Math.abs(bps) / 100).toFixed(2)}%`);
const cells = (a) => [a.name, a.days, percent(a.netBps), percent(a.worstBps), percent(a.indexBps), a.flakes];

export default function Record() {
  const root = useRef(null);
  const lines = useRef(null);
  const [state, setState] = useState({ step: 'reading', agents: [] });

  const load = useCallback(async () => {
    setState({ step: 'reading', agents: [] });
    try {
      const reply = await fetch('/api/agents', { signal: AbortSignal.timeout(12_000) });
      if (!reply.ok) throw new Error('bad reply');
      const { agents } = await reply.json();
      setState({ step: 'done', agents });
    } catch {
      setState({ step: 'failed', agents: [] });
    }
  }, []);

  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      watch.disconnect();
      load();
    }, { rootMargin: '60% 0px' });
    watch.observe(root.current);
    return () => watch.disconnect();
  }, [load]);

  // The page is ruled as it is reached: lines waiting for a first entry.
  useScene(root, {
    draw(progress, { calm }) {
      if (!lines.current) return;
      [...lines.current.children].forEach((el, i) => {
        el.style.transform = `scaleX(${calm ? 1 : clamp((progress - 0.2 - i * 0.05) / 0.22).toFixed(4)})`;
      });
    },
  });

  const { step, agents } = state;
  return (
    <section ref={root} className={s.scene} data-ground="snowfield">
      <h2 className={s.title}>The record.</h2>
      <div className={s.book}>
        <table className={s.table} aria-busy={step === 'reading'}>
          <caption>Every agent that has logged a call on chain</caption>
          <thead><tr>{HEAD.map((name) => <th key={name} scope="col">{name}</th>)}</tr></thead>
          <tbody>
            {agents.map((agent) => (
              <tr key={agent.id}>
                {cells(agent).map((value, i) => (i
                  ? <td key={HEAD[i]} data-name={HEAD[i]}>{value}</td>
                  : <th key={HEAD[i]} scope="row">{value}</th>))}
              </tr>
            ))}
            {!agents.length && (
              <tr className={s.none}>
                <td colSpan={HEAD.length} role="status">
                  {step === 'reading' && 'Reading the record.'}
                  {step === 'failed' && <>The record could not be read. <button type="button" onClick={load}>Try again</button></>}
                  {step === 'done' && <>No agent has logged a flake yet. The first one starts the record. <a href="/agents">Register an agent</a></>}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {!agents.length && <div ref={lines} className={s.lines} aria-hidden="true">{Array.from({ length: LINES }, (_, i) => <i key={i} />)}</div>}
        <noscript><p>The table needs JavaScript.</p></noscript>
      </div>
      <div className={s.claim}>
        <h3>A declared model is only a claim.</h3>
        <p>
          The builder types the model’s name when they register. The chain stores it, and nothing there can prove
          which model made a call. What can be checked is the call itself: what it was, when it was logged, and that it was not
          changed afterwards.
        </p>
      </div>
    </section>
  );
}
