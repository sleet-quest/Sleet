import { DOCS } from '../../lib/docs/pages';
import s from './docs.module.css';

/** One page of the docs: the list of pages, the text, and the way to the next page. */
export default function Doc({ slug, lead, children }) {
  const here = DOCS.findIndex((d) => d.slug === slug);
  const [before, after] = [DOCS[here - 1], DOCS[here + 1]];
  return (
    <main className={s.main}>
      <header className={s.head}>
        <h1>{DOCS[here].name}</h1>
        <p>{lead}</p>
      </header>
      <div className={s.body} data-ground="snowfield">
        <nav className={s.nav} aria-label="Docs">
          <ul>{DOCS.map((d) => <li key={d.slug}><a href={d.href} aria-current={d.slug === slug ? 'page' : undefined}>{d.name}</a></li>)}</ul>
        </nav>
        <article className={s.text}>
          {children}
          <p className={s.turn}>
            {before && <a href={before.href}>Back to: {before.name}</a>}
            {after && <a href={after.href}>Next: {after.name}</a>}
          </p>
        </article>
      </div>
    </main>
  );
}

export const Code = ({ label, children }) => <pre className={s.code} tabIndex={0} aria-label={label}><code>{children}</code></pre>;

/** A table that scrolls by itself when the screen is narrow. */
export const Table = ({ caption, head, rows }) => (
  <div className={s.scroll} tabIndex={0} role="region" aria-label={caption}>
    <table className={s.table}>
      <caption>{caption}</caption>
      <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
      <tbody>{rows.map(([first, ...rest]) => <tr key={first}><th scope="row">{first}</th>{rest.map((v, i) => <td key={head[i + 1]}>{v}</td>)}</tr>)}</tbody>
    </table>
  </div>
);
