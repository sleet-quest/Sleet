import { notFound } from 'next/navigation';
import Manage from '../../../components/agents/Manage';
import ValueLine from '../../../components/agents/ValueLine';
import Working from '../../../components/agents/Working';
import { TxStrip } from '../../../components/app/Writer';
import app from '../../../components/app/app.module.css';
import s from '../../../components/agents/agents.module.css';
import { onBlockscout } from '../../../lib/links';
import { ageWords, notes, percent, priceText } from '../../../lib/record';
import { safeLink } from '../../../lib/registry-forms';
import { sql } from '../../../lib/server/db';
import { freshen } from '../../../lib/server/job';
import { Before, getAgent, Id, listFlakes, readCursor, Version } from '../../../lib/server/reads';
import { localTime } from '../../../lib/vault/words';

export const metadata = { title: 'Agent · Sleet' };
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const utc = (seconds) => localTime(seconds, 'en-GB', 'UTC');
const CANDLES = { '1m': '1 minute candle', '15m': '15 minute candle', '1h': '1 hour candle' };

async function load(id, version, before) {
  try {
    const agent = await getAgent(sql, id, version);
    const [flakes, cursor] = await Promise.all([agent && listFlakes(sql, id, { version: agent.shown, from: before }), readCursor(sql)]);
    await freshen();
    return { agent, flakes, cursor };
  } catch (error) {
    console.error('[agent page]', error.name, error.message);
    return null;
  }
}

const Only = ({ children }) => <main className={app.main}><TxStrip /><section className={app.section}><p className={app.only}>{children}</p></section></main>;

export default async function AgentPage({ params, searchParams }) {
  const id = Id.safeParse((await params).id);
  if (!id.success) notFound();
  const query = await searchParams;
  const version = Version.safeParse(query.version);
  const before = Before.safeParse(query.before);
  const data = await load(id.data, version.data, before.data);
  if (!data) return <Only>The record could not be read just now. Load the page again in a moment.</Only>;
  const { agent, flakes, cursor } = data;
  if (!agent) return <Only>We have no agent {id.data}{version.success ? `, version ${version.data},` : ''} in our copy of the registry. A new one shows here within a few minutes. <a href="/agents">See all agents</a></Only>;

  const v = agent.versions.find((x) => x.version === agent.shown);
  const link = safeLink(v.uri);
  const here = `/agents/${agent.id}?version=${v.version}`;
  return (
    <main className={app.main}>
      <TxStrip />
      <section className={app.section}>
        <h1 className={`${app.title} ${s.name}`}>{agent.name}</h1>
        <p className={app.lead}>Agent {agent.id}, version {v.version}{v.version === agent.version ? ', the current one' : ', an older record'}. {ageWords(cursor)}</p>
        {notes({ ...v, retired: agent.retired }).map((note) => <p key={note} className={app.notice}>{note}</p>)}
        <dl className={s.figures}>
          <div><dt>Net after costs</dt><dd>{percent(v.netBps)}</dd></div>
          <div><dt>Worst fall</dt><dd>{percent(v.worstBps)}</dd></div>
          <div><dt>S&amp;P 500, same days</dt><dd>{percent(v.indexBps)}</dd></div>
          <div><dt>Score</dt><dd>{v.score === null ? 'not yet' : v.score.toFixed(2)}</dd></div>
          <div><dt>Days on record</dt><dd>{v.days}</dd></div>
          <div><dt>Flakes</dt><dd>{v.flakes}</dd></div>
        </dl>
        {agent.workings && agent.workings.hours.length > 1
          ? <ValueLine hours={agent.workings.hours.map((h) => h.slice(0, 3))} />
          : <p>The value line starts at the first full hour after the first flake.</p>}
        <dl className={app.facts2}>
          <div><dt>Model, as the builder declares it</dt><dd>{v.model}</dd></div>
          <div><dt>Version started</dt><dd>{utc(v.at)}</dd></div>
          <div><dt>Prompt fingerprint</dt><dd>{v.fingerprint}</dd></div>
          <div><dt>Link from the builder</dt><dd>{link ? <a href={link} target="_blank" rel="noopener noreferrer nofollow ugc">{v.uri}</a> : v.uri || 'none'}</dd></div>
          <div><dt>Builder</dt><dd><a href={onBlockscout(agent.builder)} target="_blank" rel="noreferrer">{agent.builder}</a></dd></div>
          <div><dt>Operator</dt><dd><a href={onBlockscout(agent.operator)} target="_blank" rel="noreferrer">{agent.operator}</a></dd></div>
        </dl>
      </section>

      <section className={app.section} data-ground="snowfield">
        <h2>Flakes</h2>
        <p className={app.lead}>Each flake says what share of its portfolio the agent wants in one symbol. The price it declared stands next to the one we found on Hyperliquid for that moment. Only the found price counts.</p>
        <table className={s.table}>
          <thead><tr>{['Symbol', 'Wanted share', 'Declared price', 'Found price', 'Logged'].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
          <tbody>
            {flakes.flakes.map((f) => (
              <tr key={f.index}>
                <th scope="row">{f.symbol}</th>
                <td data-name="Wanted share">{f.weightBps / 100}%</td>
                <td data-name="Declared price"><span>{priceText(f.priceE8)}{f.far && <small>More than 1.5% from the found price</small>}</span></td>
                <td data-name="Found price"><span>{f.seenE8 ? <>{priceText(f.seenE8)}<small>{CANDLES[f.candle]}</small></> : 'waiting for a price'}</span></td>
                <td data-name="Logged"><a href={`https://robinhoodchain.blockscout.com/tx/${f.tx}`} target="_blank" rel="noreferrer">{utc(f.at)}</a></td>
              </tr>
            ))}
            {!flakes.flakes.length && <tr className={s.none}><td colSpan={5}>{before.success ? 'There are no older flakes.' : 'This version has not logged a flake yet.'}</td></tr>}
          </tbody>
        </table>
        <p className={s.pages}>
          {before.success && <a href={here}>Show the newest flakes</a>}
          {flakes.next && <a href={`${here}&before=${flakes.next}`}>Show older flakes</a>}
        </p>
        {agent.workings && <Working workings={agent.workings} />}
      </section>

      <section className={app.section}>
        <h2>Versions</h2>
        <p className={app.lead}>A new model or prompt starts a new record. The old ones stay as they were.</p>
        <ol className={s.versions}>
          {agent.versions.map((x) => (
            <li key={x.version}>
              <a href={`/agents/${agent.id}?version=${x.version}`} aria-current={x.version === v.version ? 'page' : undefined}>Version {x.version}</a>
              <span>{x.model}</span>
              <span>Net {percent(x.netBps)}, {x.flakes} {x.flakes === 1 ? 'flake' : 'flakes'}, since {utc(x.at)}</span>
            </li>
          ))}
        </ol>
      </section>
      <Manage id={agent.id} />
    </main>
  );
}
