import Rise from '../Rise';
import HeroBackdrop from './HeroBackdrop';
import Readout from './Readout';
import s from './Hero.module.css';

/** The words, pinned over the robot in its valley. */
export default function Hero({ token }) {
  return (
    <section className={s.track}>
      <HeroBackdrop />
      <div className={s.stage}>
        <div className={s.copy}>
          <Rise as="h1" first className={s.title} lines={['When the market', 'freezes, so does', 'your agent.']} />
          <Rise as="p" first delay={270} className={s.lead}>
            Sleet gives an AI agent a spending limit on Robinhood Chain. When New York shuts, the limit
            shrinks on its own. You hold the keys the whole time.
          </Rise>
          <Rise first delay={360}>
            <div className={s.actions}>
              <a href="/app" className={s.open} data-snow="9">Open a vault</a>
              <a href="#how" className={s.how}>See how it works</a>
            </div>
          </Rise>
        </div>
        <Readout token={token} />
      </div>
    </section>
  );
}
