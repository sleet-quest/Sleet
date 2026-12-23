'use client';
import { useId, useRef, useState } from 'react';
import { useScene } from '../../lib/use-scene';
import s from './Checks.module.css';

const WAITING = 'Waiting for the contracts to be deployed';
const VERDICT = { true: 'Both sides agree.', false: 'The two sides do not agree.' };

/** One check: a button, what it is doing, and the working it prints. */
function Check({ title, text, button, waiting, run, children }) {
  const [state, setState] = useState({ step: 'idle' });
  const turn = useRef(0);
  const why = useId();
  const busy = state.step === 'busy';

  const start = async (e) => {
    e.preventDefault();
    if (busy || waiting) return;
    const mine = ++turn.current;
    const form = new FormData(e.currentTarget);
    setState({ step: 'busy', note: 'Asking now' });
    try {
      const tools = await import('../../lib/checks');
      const result = await run(tools, form, (note) => { if (mine === turn.current) setState({ step: 'busy', note }); });
      setState({ step: 'done', result });
    } catch (error) {
      console.warn('[check]', error?.shortMessage ?? error?.message);
      setState({ step: 'failed' });
    }
  };

  const { result } = state;
  return (
    <li className={s.check}>
      <div>
        <h3>{title}</h3>
        <p>{text}</p>
        <form onSubmit={start}>
          {children}
          <button type="submit" className={s.go} disabled={waiting} aria-describedby={waiting ? why : undefined}>{button}</button>
        </form>
      </div>
      <div className={s.out} role="status" data-step={state.step}>
        {waiting && <p id={why}>{WAITING}</p>}
        {!waiting && state.step === 'idle' && <p>The working appears here.</p>}
        {busy && <p>{state.note}</p>}
        {state.step === 'failed' && <p>No answer came back. Check your connection and try again.</p>}
        {result?.lines && (
          <dl>{result.lines.map(([name, value], i) => <div key={name} style={{ '--i': i }}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
        )}
        {result?.rows && (
          <>
            <table>
              <thead><tr>{result.head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
              <tbody>
                {result.rows.map(([symbol, ...rest], i) => (
                  <tr key={symbol} style={{ '--i': i }}><th scope="row">{symbol}</th>{rest.map((v, k) => <td key={k}>{v}</td>)}</tr>
                ))}
              </tbody>
            </table>
            <p>Ours were read {result.age} s ago and are kept for 15 s, so a small difference is normal.</p>
          </>
        )}
        {typeof result?.ok === 'boolean' && <p className={s.verdict}>{VERDICT[result.ok]}</p>}
      </div>
    </li>
  );
}

const positive = (form, name, max) => {
  const text = String(form.get(name)).trim();
  return /^\d{1,18}$/.test(text) && Number(text) > 0 && Number(text) <= max ? text : null;
};

export default function Checks({ deployed }) {
  const root = useRef(null);
  useScene(root); // nothing to draw, but it lets the heading follow the wind
  const id = useId();
  return (
    <section ref={root} className={s.scene} data-ground="snowfield">
      <h2 className={s.title}>Check it yourself.</h2>
      <p className={s.lead}>These run in your browser and ask the source directly. Our server is only one of the two sides.</p>
      <ol className={s.list}>
        <Check
          title="Read the clock" button="Read the clock" waiting={!deployed}
          text="Asks SleetClock for its phase and its number of sessions, and compares them with the calendar this page uses."
          run={(tools) => tools.readClock()}
        />
        <Check
          title="Replay a record" button="Replay a record" waiting={!deployed}
          text="Fetches every flake one agent version has logged, rebuilds the hash chain here, and compares the last hash with the one on chain."
          run={async (tools, form, onProgress) => {
            const agent = positive(form, 'agent', 1e15);
            const version = positive(form, 'version', 4294967295);
            if (!agent || !version) return { ok: null, lines: [['Not started', 'Agent and version are whole numbers from 1.']] };
            return tools.replayRecord({ agentId: BigInt(agent), version: Number(version), onProgress });
          }}
        >
          <label htmlFor={`${id}a`}>Agent <input id={`${id}a`} name="agent" inputMode="numeric" defaultValue="1" maxLength={15} disabled={!deployed} /></label>
          <label htmlFor={`${id}v`}>Version <input id={`${id}v`} name="version" inputMode="numeric" defaultValue="1" maxLength={10} disabled={!deployed} /></label>
        </Check>
        <Check
          title="Compare our prices" button="Compare our prices"
          text="Fetches the same symbols from Hyperliquid without our server, and shows the difference."
          run={(tools) => tools.comparePrices()}
        />
      </ol>
      <noscript><p>The checks need JavaScript.</p></noscript>
    </section>
  );
}
