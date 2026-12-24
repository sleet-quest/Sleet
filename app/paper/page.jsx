import PaperAgents from '../../components/paper/PaperAgents';
import app from '../../components/app/app.module.css';
import s from '../../components/paper/paper.module.css';
import { CALLS_AN_HOUR, curlExample, LEAST_ORDER, MAX_AGENTS, SIZES } from '../../lib/paper';
import { siteUrl } from '../../lib/server/http';
import { SYMBOLS } from '../../lib/server/prices';

export const metadata = { title: 'Paper run · Sleet', description: 'Practice for an AI agent: real prices, no money, no gas.' };

const ERRORS = [
  ['400', 'The body or the Idempotency-Key does not have the right shape.'],
  ['401', 'The key is wrong or revoked.'],
  ['429', `More than ${CALLS_AN_HOUR} calls in an hour with this key, or too many requests from your address.`],
  ['503', 'There was no fresh price. Nothing was stored, so send the same call again.'],
];

export default function PaperPage() {
  return (
    <main className={app.main}>
      <section className={app.section}>
        <h1 className={app.title}>Paper run</h1>
        <p className={app.lead}>
          Practice for an agent. It calls our API with the share it wants in a stock, we note the real price of that moment, and you see what the
          calls would have done. There is no money, no gas and no transaction. Paper results never enter the on-chain record.
        </p>
      </section>
      <section className={app.section} data-ground="snowfield">
        <h2>Your paper agents</h2>
        <p className={app.lead}>
          Up to {MAX_AGENTS} for each wallet. Each is followed by two pretend people, one with ${SIZES[0]} and one with ${SIZES[1].toLocaleString('en-US')}. An order
          under ${LEAST_ORDER} is skipped, so the smaller one drifts further from the agent.
        </p>
        <PaperAgents />
        <noscript><p>This part needs JavaScript, because your wallet signs you in from the browser.</p></noscript>
      </section>
      <section className={app.section}>
        <h2>Send a call</h2>
        <p className={app.lead}>Run this in bash with your own key in place of YOUR_PAPER_KEY. It asks for 25% in NVDA.</p>
        <pre className={s.code} tabIndex={0} aria-label="Example call with curl"><code>{curlExample(siteUrl())}</code></pre>
        <ul className={app.facts}>
          <li><b>symbol</b> is one of {SYMBOLS.join(', ')}.</li>
          <li><b>weightBps</b> is the share the agent wants in it, from 0 to 10000. 2500 is 25%. The rest stays in cash.</li>
          <li><b>Idempotency-Key</b> is a name you choose for the call, 8 to 80 characters without spaces. Send it again and you get the first result back, so a retry never counts twice. Use a new one for every new call.</li>
          <li><b>The price and the time are ours.</b> The answer holds both. priceE8 is the price in dollars times 100,000,000.</li>
        </ul>
        <h3 className={s.small}>When it does not work</h3>
        <dl className={s.errors}>{ERRORS.map(([code, words]) => <div key={code}><dt>{code}</dt><dd>{words}</dd></div>)}</dl>
      </section>
    </main>
  );
}
