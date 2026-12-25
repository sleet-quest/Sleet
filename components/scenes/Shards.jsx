import Rise from '../Rise';
import s from './Shards.module.css';

const PARTS = [
  ['The vault.', 'A contract that holds the money. Nobody but you can withdraw.'],
  ['You.', 'Your wallet sets every limit, and can freeze or empty the vault at any hour.'],
  ['Your agents.', 'Each has its own key, its own limits and its own list of addresses it may pay.'],
];

/** The three parts of Sleet, as steps going down. */
export default function Shards() {
  return (
    <section className={s.section} id="how">
      <Rise as="h2" className={s.title} lines={['Three pieces.', 'One of them is you.']} />
      <div className={s.steps}>
        {PARTS.map(([title, text], i) => (
          <Rise key={title} className={s.step} delay={i * 90}>
            <div className={s.panel} data-snow="16">
              <h3>{title}</h3>
              <p>{text}</p>
            </div>
          </Rise>
        ))}
      </div>
    </section>
  );
}
