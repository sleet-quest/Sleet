'use client';
import { useCallback, useEffect, useState } from 'react';
import { localTime } from '../../lib/vault/words';
import { TextField } from '../app/LimitFields';
import app from '../app/app.module.css';
import table from '../agents/agents.module.css';

const WHY = {
  slow_down: 'Too many tries. Wait 15 minutes.',
  wrong_code: 'That code was not accepted. It may be mistyped, used or too old.',
  bad_request: 'Check the email and the code.',
};
const say = (code) => WHY[code] ?? 'The server did not answer as it should. Try again in a moment.';
const post = async (path, body) => {
  const reply = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
  const data = await reply?.json().catch(() => null);
  if (!reply?.ok) throw new Error(data?.error ?? 'no_answer');
  return data;
};

function age(from, now) {
  if (from === null) return 'never';
  const m = Math.max(0, Math.floor((now - from) / 60));
  if (m < 1) return 'less than a minute ago';
  if (m < 120) return `${m} ${m === 1 ? 'minute' : 'minutes'} ago`;
  return `${Math.floor(m / 60)} hours ago`;
}

function SignIn({ onToken, ended }) {
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState('email');
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState(ended ? 'Your 15 minutes are over. Sign in again.' : null);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setSaid(null);
    try {
      if (step === 'email') {
        await post('/api/ops/code', { email });
        setStep('code');
        setSaid('If this address is the operator’s, a code is on its way to it.');
      } else {
        onToken((await post('/api/ops/token', { email, otp })).token);
        return;
      }
    } catch (error) {
      setSaid(say(error.message));
    }
    setBusy(false);
  };
  return (
    <form className={app.panel} style={{ maxWidth: 560 }} onSubmit={submit}>
      <h2>Sign in</h2>
      {step === 'email'
        ? <TextField label="Email" type="email" autoComplete="email" maxLength={254} required value={email} onChange={setEmail} />
        : <TextField label="Code from the email" inputMode="numeric" autoComplete="one-time-code" maxLength={8} required value={otp} onChange={setOtp} />}
      <div className={app.buttons}>
        <button type="submit" className={app.solid} disabled={busy}>{step === 'email' ? 'Send a code' : 'Sign in'}</button>
        {step === 'code' && <button type="button" className={app.plain} onClick={() => { setStep('email'); setOtp(''); setSaid(null); }}>Use another email</button>}
      </div>
      <p role="status">{said}</p>
    </form>
  );
}

const Facts = ({ rows }) => <dl className={app.facts2}>{rows.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>;

function Numbers({ data }) {
  const { now, cursor, cronAt, priceAt, prices, rows, assist } = data;
  const utc = (seconds) => localTime(seconds, 'en-GB', 'UTC');
  return (
    <>
      <Facts rows={[
        ['Indexer lag', cursor.lagMinutes === null ? 'no full read yet' : `${cursor.lagMinutes} min`],
        ['Last block read', cursor.block ?? 'none'],
        ['Last cron run', cronAt === null ? 'none recorded yet' : `${utc(cronAt)}, ${age(cronAt, now)}`],
        ['Price age', priceAt === null ? 'no price' : `${Math.max(0, Math.round(now - priceAt))} s, for ${prices} symbols`],
        ['Read at', utc(now)],
      ]} />
      <h2 style={{ marginTop: 48 }}>Assistant, last 7 days</h2>
      {assist.length ? (
        <div className={table.scroll} tabIndex={0} role="region" aria-label="Assistant, last 7 days">
          <table className={table.plainTable}>
            <thead><tr>{['Engine', 'Runs', 'Success', 'Average time'].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
            <tbody>{assist.map((a) => <tr key={a.engine}><td>{a.engine}</td><td>{a.runs}</td><td>{Math.round((a.ok / a.runs) * 100)}%</td><td>{a.ms} ms</td></tr>)}</tbody>
          </table>
        </div>
      ) : <p>Nobody has used it.</p>}
      <h2 style={{ marginTop: 48 }}>Rows</h2>
      <Facts rows={rows.map((r) => [r.name, r.rows])} />
    </>
  );
}

/** The token lives in memory only. A reload signs the operator out. */
export default function Ops() {
  const [token, setToken] = useState(null);
  const [ended, setEnded] = useState(false);
  const [data, setData] = useState(null);
  const [said, setSaid] = useState(null);
  const load = useCallback(async () => {
    const reply = await fetch('/api/ops', { headers: { Authorization: `Bearer ${token}` } }).catch(() => null);
    if (reply?.status === 401) {
      setToken(null);
      setData(null);
      setEnded(true);
      return;
    }
    const next = reply?.ok ? await reply.json().catch(() => null) : null;
    if (next) setData(next);
    setSaid(next ? null : 'The numbers could not be read just now.');
  }, [token]);
  useEffect(() => { if (token) load(); }, [token, load]);
  return (
    <main className={app.main}>
      <section className={app.section}>
        <h1 className={app.title}>Operator</h1>
        {!token ? <SignIn key={String(ended)} ended={ended} onToken={(t) => { setEnded(false); setToken(t); }} /> : (
          <>
            {data ? <Numbers data={data} /> : <p>Reading the numbers.</p>}
            <p role="status">{said}</p>
            <div className={app.buttons} style={{ marginTop: 32 }}>
              <button type="button" className={app.outline} onClick={load}>Read again</button>
              <button type="button" className={app.plain} onClick={() => { setToken(null); setData(null); }}>Sign out</button>
            </div>
          </>
        )}
        <noscript><p>This page needs JavaScript.</p></noscript>
      </section>
    </main>
  );
}
