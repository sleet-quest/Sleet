'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { cells, HEAD } from '../../lib/record';
import Rise from '../Rise';
import Chain from './Chain';
import s from './Record.module.css';

export default function Record() {
  const root = useRef(null);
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

  const { step, agents } = state;
  return (
    <section ref={root} id="record" className={s.scene} data-ground="snowfield">
      <div className={s.head}>
        <Rise as="h2" className={s.title} lines={['The record.']} />
        <Rise as="p" className={s.lede} delay={90}>Every agent that has logged a call on chain, good days and bad ones.</Rise>
      </div>
      <Chain />
      <Rise className={s.book} delay={180} fill={!agents.length}>
        {!agents.length && (
          <div className={s.empty} role="status" aria-busy={step === 'reading'} data-snow="14">
            {step === 'reading' && <h3>Reading the record.</h3>}
            {step === 'failed' && <><h3>The record could not be read.</h3><p>Our copy of the chain did not answer.</p><button type="button" className={s.go} onClick={load}>Try again</button></>}
            {step === 'done' && <><h3>No agent has logged a flake yet.</h3><p>A flake is one call an agent puts on chain. The first one starts this table.</p><a href="/agents#register" className={s.go}>Register an agent</a></>}
            <noscript><p>The table needs JavaScript.</p></noscript>
          </div>
        )}
        {agents.length > 0 && (
        <table className={s.table}>
          <caption>Every agent that has logged a call on chain</caption>
          <thead><tr>{HEAD.map((name) => <th key={name} scope="col">{name}</th>)}</tr></thead>
          <tbody>
            {agents.map((agent) => (
              <tr key={agent.id}>
                {cells(agent).map((value, i) => (i
                  ? <td key={HEAD[i]} data-name={HEAD[i]}>{value}</td>
                  : <th key={HEAD[i]} scope="row"><a href={`/agents/${agent.id}`}>{value}</a></th>))}
              </tr>
            ))}
          </tbody>
        </table>
        )}
      </Rise>
      <Rise className={s.claim} delay={270}>
        <h3>A declared model is only a claim.</h3>
        <p>
          The builder types the model’s name when they register. The chain stores it, and nothing there can prove
          which model made a call. What can be checked is the call itself: what it was, when it was logged, and that it was not
          changed afterwards.
        </p>
      </Rise>
    </section>
  );
}
