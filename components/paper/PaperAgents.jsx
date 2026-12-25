'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAccount } from 'wagmi';
import { MAX_AGENTS, needWords } from '../../lib/paper';
import { percent, priceText } from '../../lib/record';
import { localTime } from '../../lib/vault/words';
import { useSession } from '../../lib/wallet/use-session';
import ValueLine from '../agents/ValueLine';
import { TextField } from '../app/LimitFields';
import Deck, { Pager } from '../console/Deck';
import WalletButton from '../WalletButton';
import app from '../app/app.module.css';
import table from '../agents/agents.module.css';
import s from './paper.module.css';

const WHY = {
  sign_in: 'Your sign-in has ended. Load the page and sign in again.',
  slow_down: 'That was too many requests. Wait a few minutes and try again.',
  too_many: `This wallet has its ${MAX_AGENTS} paper agents already.`,
  bad_request: 'The name or the model was not accepted. Use 1 to 48 plain characters for each.',
  not_found: 'That key is not active any more. Load the page to see how it stands.',
  wrong_chain: 'Switch your wallet to Robinhood Chain first.',
};
const why = (code) => WHY[code] ?? 'Our server did not answer as it should. Try again in a moment.';
const utc = (seconds) => localTime(seconds, 'en-GB', 'UTC');
const dollars = (n) => `$${n.toLocaleString('en-US')}`;

async function ask(method = 'GET', body, path = '/api/paper') {
  const reply = await fetch(path, body && { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
  const data = await reply?.json().catch(() => null);
  if (!reply?.ok || !data) throw new Error(data?.error ?? 'no_answer');
  return data;
}

function textProblem(text) {
  const length = [...text.trim()].length;
  if (!length) return 'Fill this in first.';
  return length > 48 ? `Use at most 48 characters. This is ${length}.` : null;
}

/** The one time a key is on screen. It is in no storage, only in this component. */
function KeyOnce({ made, onClose }) {
  const [copied, setCopied] = useState(null);
  const box = useRef(null);
  useEffect(() => box.current?.focus(), [made.key]);
  const copy = () => navigator.clipboard.writeText(made.key).then(() => setCopied(true), () => setCopied(false));
  return (
    <div className={s.key} ref={box} tabIndex={-1} role="group" aria-label="The new key">
      <p><b>The key for {made.name}. It is shown only now.</b> We keep a fingerprint of it, not the key itself. Whoever has it can send paper calls for this agent, and nothing else.</p>
      <code>{made.key}</code>
      <div className={app.buttons}>
        <button type="button" className={app.solid} onClick={copy}>Copy the key</button>
        <button type="button" className={app.outline} onClick={onClose}>I have saved it, hide the key</button>
      </div>
      <p role="status">{copied === true && 'Copied the key.'}{copied === false && 'Your browser did not let us copy the key. Select it and copy it by hand.'}</p>
    </div>
  );
}

/** `part` shows only the table or only the lines; without it both stand on the page. */
function Record({ record, count, part }) {
  if (record === 'no_price') return <p>The hourly prices could not be read just now, so there is no paper record to show. Load the page again in a moment.</p>;
  if (!record) return <p>{count ? 'The paper record starts at the first full hour after the first call.' : 'No paper call yet. Send one with the key, as shown below.'}</p>;
  const [small, large] = record.followers;
  const same = small.skipped + large.skipped === 0;
  return (
    <>
      {part !== 'lines' && <table className={s.followers}>
        <caption>Paper results after costs, over {record.days} {record.days === 1 ? 'day' : 'days'}. {needWords(record.needs)}</caption>
        <thead><tr>{['Follower', 'Paper net', 'Paper worst fall', 'Paper score', 'Paper orders skipped'].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>
          {record.followers.map((f) => (
            <tr key={f.start}>
              <th scope="row">Paper {dollars(f.start)}</th>
              <td data-name="Paper net">{percent(f.netBps)}</td>
              <td data-name="Paper worst fall">{percent(f.worstBps)}</td>
              <td data-name="Paper score">{f.score === null ? 'not yet' : f.score.toFixed(2)}</td>
              <td data-name="Paper orders skipped">{f.skipped}</td>
            </tr>
          ))}
        </tbody>
      </table>}
      {part !== 'table' && record.hours.length > 1 && (
        <ValueLine hours={record.hours} title="Paper value" against=", for both followers" names={record.followers.map((f) => `Paper, ${dollars(f.start)}`)} />
      )}
      {part === 'lines' && record.hours.length <= 1 && <p>The lines start after the second full hour.</p>}
      {part !== 'lines' && <p>{same ? 'No paper order was under $1 so far, so the two lines are the same. ' : ''}Paper, S&amp;P 500 over the same hours: {record.indexBps === null ? 'no price' : percent(record.indexBps)}.</p>}
    </>
  );
}

const Calls = ({ calls }) => (
  <table className={table.plainTable}>
    <thead><tr>{['Time', 'Symbol', 'Paper share', 'Paper price'].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
    <tbody>{calls.map((c, i) => <tr key={`${c.at}-${i}`}><td>{utc(c.at)}</td><td>{c.symbol}</td><td>{c.weightBps / 100}%</td><td>{priceText(c.priceE8)}</td></tr>)}</tbody>
  </table>
);

/** The key's two buttons. Each asks once more before it does anything. */
function Keys({ agent, busy, onKey, onRevoke }) {
  const [sure, setSure] = useState(null); // 'revoke' or 'replace', once pressed
  const start = (what) => () => { if (sure === what) { setSure(null); (what === 'revoke' ? onRevoke : onKey)(agent); } else setSure(what); };
  return (
    <>
      <div className={app.actions}>
        {!agent.revoked && <button type="button" className={app.plain} disabled={busy} onClick={start('revoke')}>{sure === 'revoke' ? 'Yes, revoke the key' : 'Revoke the key'}</button>}
        <button type="button" className={app.plain} disabled={busy} onClick={agent.revoked ? () => onKey(agent) : start('replace')}>
          {sure === 'replace' ? 'Yes, make a new key' : 'Make a new key'}
        </button>
        {sure && <button type="button" className={app.plain} onClick={() => setSure(null)}>Keep the key</button>}
      </div>
      {sure && <p role="status">The present key stops working at once. The paper record stays.</p>}
    </>
  );
}

const About = ({ agent }) => <p>{agent.model}. Since {utc(agent.created)}. Paper calls: {agent.count}. {agent.revoked ? 'Its key is revoked.' : 'Its key is active.'}</p>;

function Agent({ agent, ...rest }) {
  return (
    <li className={s.agent}>
      <h3>{agent.name}</h3>
      <About agent={agent} />
      <Record record={agent.record} count={agent.count} />
      {agent.calls.length > 0 && (
        <details className={s.calls}>
          <summary>Show the last paper calls</summary>
          <div className={s.scroll} tabIndex={0} role="region" aria-label="Paper calls"><Calls calls={agent.calls} /></div>
        </details>
      )}
      <Keys agent={agent} {...rest} />
    </li>
  );
}

/** The same agent in the app, one part at a time. */
function AgentParts({ agent, ...rest }) {
  const [part, setPart] = useState('table');
  return (
    <div className={app.agent}>
      <h3>{agent.name}</h3>
      <div className={app.actions}>
        {[['table', 'Results'], ['lines', 'Value line'], ['calls', 'Last calls'], ['key', 'Key']].map(([name, label]) => (
          <button key={name} type="button" className={app.plain} aria-pressed={part === name} onClick={() => setPart(name)}>{label}</button>
        ))}
      </div>
      {(part === 'table' || part === 'lines') && <Record record={agent.record} count={agent.count} part={part} />}
      {part === 'calls' && (agent.calls.length ? <Pager list={agent.calls} size={3} name="Paper calls">{(rows) => <Calls calls={rows} />}</Pager> : <p>No paper call yet.</p>)}
      {part === 'key' && <><About agent={agent} /><Keys agent={agent} {...rest} /></>}
    </div>
  );
}

function Mine({ onEnded, deck }) {
  const [agents, setAgents] = useState(null);
  const [made, setMade] = useState(null);
  const [said, setSaid] = useState(null);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [model, setModel] = useState('');
  const [fresh, setFresh] = useState(false); // in the app: the form for another agent is open

  const load = useCallback(() => ask().then((d) => setAgents(d.agents), (error) => {
    if (error.message === 'sign_in') onEnded();
    else setAgents((old) => old ?? 'failed');
  }), [onEnded]);
  useEffect(() => { load(); }, [load]);

  const run = async (work) => {
    setBusy(true);
    setSaid(null);
    try {
      setSaid(await work() ?? null);
      await load();
    } catch (error) {
      setSaid(why(error.message));
    } finally {
      setBusy(false);
    }
  };
  const create = (e) => {
    e?.preventDefault();
    if (wrong || busy) return;
    run(async () => {
      const { key } = await ask('POST', { name, model });
      setMade({ key, name: name.trim() });
      setName('');
      setModel('');
      setFresh(false);
    });
  };
  const newKey = (agent) => run(async () => {
    const { key } = await ask('POST', { id: agent.id }, '/api/paper/key');
    setMade({ key, name: agent.name });
  });
  const revoke = (agent) => run(async () => {
    await ask('DELETE', { id: agent.id });
    setMade(null);
    return `Revoked the key of ${agent.name}.`;
  });

  const wrong = textProblem(name) ?? textProblem(model);
  if (!agents) return <p role="status">Reading your paper agents.</p>;
  if (agents === 'failed') return <p role="status">Your paper agents could not be read just now. <button type="button" className={app.plain} onClick={load}>Try again</button></p>;
  const nameField = <TextField label="Name" maxLength={60} value={name} onChange={setName} problem={name ? textProblem(name) : null} hint="Only you see it here." />;
  const modelField = <TextField label="Model" maxLength={60} value={model} onChange={setModel} problem={model ? textProblem(model) : null} hint="Whatever the agent runs on. We do not check it." />;
  if (deck) {
    if (made) return <KeyOnce key={made.key} made={made} onClose={() => setMade(null)} />;
    const room = agents.length < MAX_AGENTS;
    return (
      <div className={app.fill}>
        <div>
          {said && <p role="status" className={app.stop}>{said}</p>}
          {agents.length > 0 && room && <button type="button" className={app.plain} onClick={() => setFresh(!fresh)}>{fresh ? 'Back to your paper agents' : 'Create another paper agent'}</button>}
        </div>
        {fresh || !agents.length ? (
          <Deck cards={[
            { id: 'name', title: 'What is it called?', problem: textProblem(name), body: nameField },
            { id: 'model', title: 'What does it run on?', problem: textProblem(model), body: (
              <>{modelField}<div className={app.buttons}><button type="button" className={app.solid} disabled={Boolean(wrong) || busy} onClick={() => create()}>Create a paper agent</button></div></>
            ) },
          ]}
          />
        ) : <Pager list={agents} size={1} name="Your paper agents">{([agent]) => <AgentParts key={agent.id} agent={agent} busy={busy} onKey={newKey} onRevoke={revoke} />}</Pager>}
      </div>
    );
  }
  return (
    <>
      <p role="status" className={app.stop}>{said}</p>
      {made && <KeyOnce key={made.key} made={made} onClose={() => setMade(null)} />}
      {agents.length > 0
        ? <ul className={s.list}>{agents.map((agent) => <Agent key={agent.id} agent={agent} busy={busy} onKey={newKey} onRevoke={revoke} />)}</ul>
        : <p>This wallet has no paper agent yet.</p>}
      {agents.length < MAX_AGENTS ? (
        <form className={`${app.panel} ${s.new}`} data-snow="" onSubmit={create} noValidate>
          <h2>Create a paper agent</h2>
          {nameField}
          {modelField}
          <div className={app.buttons}><button type="submit" className={app.solid} disabled={Boolean(wrong) || busy}>Create a paper agent</button></div>
        </form>
      ) : <p>This wallet has its {MAX_AGENTS} paper agents. If a key is lost, make a new one for the same agent.</p>}
    </>
  );
}

/** `deck` is the app: one thing at a time on one screen. */
export default function PaperAgents({ deck = false }) {
  const { address: wallet } = useAccount();
  const { address, loading, busy, signIn, signOut } = useSession();
  const [said, setSaid] = useState(null);
  const ended = useCallback(() => { signOut().catch(() => {}); setSaid(WHY.sign_in); }, [signOut]);
  const enter = () => {
    setSaid(null);
    signIn().catch((error) => setSaid(error.message === 'wrong_chain' ? WHY.wrong_chain : 'You are not signed in. Your wallet refused, or our server did not accept the signature. Try again.'));
  };
  // the first render is the same on the server, which knows nothing of the wallet
  if (loading) return <p role="status">Looking for your wallet.</p>;
  if (address) {
    if (deck) return <Mine key={address} onEnded={ended} deck />;
    return (
      <>
        <Mine key={address} onEnded={ended} />
        <p className={s.out}><button type="button" className={app.plain} onClick={() => signOut().catch(() => setSaid('You are still signed in. Our server did not answer.'))}>Sign out</button></p>
        <p role="status">{said}</p>
      </>
    );
  }
  return (
    <div className={app.gate}>
      <p>{wallet ? 'Sign in to prove that this wallet is yours. It is a message, not a transaction, and it costs nothing.' : 'Connect a wallet to create a paper agent. It is never asked for money here.'}</p>
      {wallet ? <button type="button" className={app.solid} disabled={busy} onClick={enter}>{busy ? 'Waiting for your wallet' : 'Sign in'}</button> : <WalletButton className={app.solid} />}
      <p role="status">{said}</p>
    </div>
  );
}
