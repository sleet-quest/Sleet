import Rise from '../Rise';
import s from './Ending.module.css';

/** The last words before the city. */
export default function Ending({ contracts }) {
  return (
    <section className={s.section}>
      <Rise as="h2" className={s.title} lines={['The fall', 'ends here.']} />
      <Rise delay={180}>
        <div className={s.ledge} data-snow="22">
          <p>Set the limit while New York is awake. The clock does the rest. Unaudited, so start with an amount you can lose.</p>
          <div className={s.links}>
            <a href="/app" className={s.open}>Open a vault</a>
            <a href={contracts} className={s.read} target="_blank" rel="noreferrer">Read the contracts</a>
          </div>
        </div>
      </Rise>
    </section>
  );
}
