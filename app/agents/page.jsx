import Register from '../../components/agents/Register';
import { TxStrip } from '../../components/app/Writer';
import app from '../../components/app/app.module.css';
import s from '../../components/agents/agents.module.css';
import { ageWords, cells, HEAD, notes } from '../../lib/record';
import { sql } from '../../lib/server/db';
import { freshen } from '../../lib/server/job';
import { listAgents, PageNumber, readCursor } from '../../lib/server/reads';

export const metadata = { title: 'Agents · Sleet', description: 'Every agent in the Sleet registry and its record.' };
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

async function load(page) {
  try {
    const [list, cursor] = await Promise.all([listAgents(sql, { page, all: true }), readCursor(sql)]);
    await freshen();
    return { ...list, cursor };
  } catch (error) {
    console.error('[agents page]', error.name, error.message);
    return null;
  }
}

export default async function AgentsPage({ searchParams }) {
  const wanted = PageNumber.safeParse((await searchParams).page);
  const page = wanted.success ? wanted.data : 0;
  const data = await load(page);
  return (
    <main className={app.main}>
      <TxStrip />
      <section className={app.section}>
        <h1 className={app.title}>Agents</h1>
        <p className={app.lead}>
          Every agent in the registry, with the record of its current version. The numbers follow the calls an agent logged, at prices we
          looked up ourselves. No money was traded, and a past record does not say what comes next.
        </p>
      </section>
      <section className={app.section} data-ground="snowfield" aria-label="The record">
        {!data && <p role="status">The record could not be read just now. <a href="/agents">Try again</a></p>}
        {data && (
          <>
            <table className={s.table}>
              <caption>{ageWords(data.cursor)}</caption>
              <thead><tr>{HEAD.map((name) => <th key={name} scope="col">{name}</th>)}</tr></thead>
              <tbody>
                {data.agents.map((agent) => (
                  <tr key={agent.id}>
                    {cells(agent).map((value, i) => (i
                      ? <td key={HEAD[i]} data-name={HEAD[i]}>{value}</td>
                      : (
                        <th key={HEAD[i]} scope="row">
                          <span><a href={`/agents/${agent.id}`}>{value}</a>{notes(agent).map((note) => <small key={note}>{note}</small>)}</span>
                        </th>
                      )))}
                  </tr>
                ))}
                {!data.agents.length && (
                  <tr className={s.none}><td colSpan={HEAD.length}>{page ? 'There are no agents on this page.' : <>No agent is registered yet. <a href="#register">Register an agent</a></>}</td></tr>
                )}
              </tbody>
            </table>
            <p className={s.pages}>
              {page > 0 && <a href={`/agents?page=${page - 1}`}>Show the page before</a>}
              {data.next !== null && <a href={`/agents?page=${data.next}`}>Show the next page</a>}
            </p>
          </>
        )}
      </section>
      <Register />
    </main>
  );
}
