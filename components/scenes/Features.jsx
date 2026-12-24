import { VERDICTS } from '../../lib/contracts';
import { LIST, PAYEES, PLAIN, RECORDS } from '../../lib/feature-examples';
import { newYork, timeWords } from '../../lib/market/words';
import Rise from '../Rise';
import { DayLine, Freeze, Spend } from './FeaturePictures';
import s from './Features.module.css';

const Example = () => <span className={s.example}>Example</span>;
const short = (hash) => hash.slice(0, 10);

function Feature({ id, title, text, link, href, large, wait, children }) {
  return (
    <Rise as="li" id={id} className={large ? s.large : s.small} delay={wait} fill>
      <article className={s.panel} data-snow="14">
        <h3>{title}</h3>
        <p>{text}</p>
        <div className={s.picture}>{children}</div>
        <a href={href} className={s.link}>{link}</a>
      </article>
    </Rise>
  );
}

/** `day` is a real trading day { open, close } from the calendar. */
export default function Features({ day }) {
  const opens = newYork(day.open).minutes;
  const closes = newYork(day.close).minutes;
  return (
    <section className={s.scene} id="features">
      <Rise as="h2" className={s.title} lines={['Everything your agent may do,', 'and nothing more.']} />
      <Rise as="p" className={s.lede} delay={180}>You set the rules once. The vault checks every one of them before each payment, on chain.</Rise>
      <ul className={s.grid}>
        <Feature
          id="spending-limits" title="Spending limits" large
          text="Three limits at once: one spend, one day and the total. The smallest one that is left decides."
          href="/docs/limits" link="Read how limits work"
        >
          <Spend />
        </Feature>
        <Feature
          id="allowed-addresses" title="Allowed addresses" wait={90}
          text="An agent can pay only the addresses you put on its list."
          href="/docs/limits#who" link="Read who may be paid"
        >
          <Example />
          <p className={s.note}>On the list: {LIST.join(' and ')}</p>
          <ul className={s.payees}>
            {PAYEES.map(({ to, verdict, paid }) => (
              <li key={to} data-no={paid ? undefined : ''}>
                <b>{to}</b> <span>{paid ? 'Accepted' : 'Refused'}</span>
                <small>{paid ? 'It is on the agent’s list.' : VERDICTS[verdict][1]}</small>
              </li>
            ))}
          </ul>
        </Feature>
        <Feature
          id="freeze" title="Freeze and revoke" wait={180}
          text="Freezing stops an agent at once, until you undo it. Revoking voids all its limits and its list."
          href="/docs/limits#stop" link="Read how to stop an agent"
        >
          <Freeze />
        </Feature>
        <Feature
          id="plain-language" title="Plain-language limits"
          text="Type the limit as a sentence, check the numbers, then sign."
          href="#words" link="Try it with your own sentence"
        >
          <Example />
          <p className={s.sentence}>{PLAIN.pieces.map(({ text, mark }, i) => (mark ? <mark key={i}>{text}</mark> : text))}</p>
          <dl className={s.fields}>
            {PLAIN.fields.map(({ label, unit, value }, i) => (
              <div key={label}><dt>{label}</dt><dd><span className={s.lands} style={{ '--i': i }}>{value}</span> {unit}</dd></div>
            ))}
          </dl>
        </Feature>
        <Feature
          id="agent-records" title="Agent records" wait={90}
          text="Each call holds the hash of the one before it, so a missing one shows."
          href="/docs/agents#chain" link="Read how records are linked"
        >
          <Example />
          <ol className={s.chain}>
            {RECORDS.map(({ symbol, share, before, hash }, i) => (
              <li key={hash}>
                <b>{symbol} {share}</b>
                <span>after {i ? short(before) : 'nothing'}</span>
                <span>hash <em>{short(hash)}</em></span>
              </li>
            ))}
          </ol>
        </Feature>
        <Feature
          id="market-clock" title="Market clock" large wait={180}
          text={`The limit drops at ${timeWords(closes)} in New York, when the market shuts, and comes back with the opening bell.`}
          href="/docs/clock" link="Read about the market clock"
        >
          <DayLine opens={opens} closes={closes} />
        </Feature>
      </ul>
    </section>
  );
}
