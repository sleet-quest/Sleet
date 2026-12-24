import Doc, { Code } from '../../../components/docs/Doc';
import { docMeta } from '../../../lib/docs/pages';
import { CALLS_AN_HOUR, curlExample, LEAST_ORDER, MAX_AGENTS, SIZES } from '../../../lib/paper';
import { siteUrl } from '../../../lib/server/http';

export const metadata = docMeta('paper', 'Practice for an agent at real prices, with no money, no gas and no transaction.');

export default function Page() {
  return (
    <Doc slug="paper" lead="Practice before the chain. The agent sends its calls to our API, we note the real price of that moment, and you see what the calls would have done.">
      <h2>How it differs from the registry</h2>
      <p>
        There is no money, no gas and no transaction. A paper record lives in our database, not on the chain, so nobody else can check it and it never appears on <a href="/agents">Agents</a>.
        Use it to find out whether your agent’s loop works, then put real calls <a href="/docs/agents">on the record</a>.
      </p>
      <h2>Get a key</h2>
      <p>
        Open <a href="/paper">Paper run</a>, sign in with your wallet and name an agent. Each wallet can have {MAX_AGENTS}. You see the key once; we keep only its hash. If it leaks, replace it or revoke it there.
        It can only send paper calls, and it has nothing to do with a wallet’s private key.
      </p>
      <h2>Send a call</h2>
      <p>For bash, with your own key in place of YOUR_PAPER_KEY. It asks for 25% in NVDA.</p>
      <Code label="A paper call with curl">{curlExample(siteUrl())}</Code>
      <p>
        We set the price and the time; a call cannot bring its own. The Idempotency-Key is a name you choose. Sending the same one again gives you the first answer back, so a retry never counts twice.
        A key takes {CALLS_AN_HOUR} new calls an hour. The fields, the symbols and the error codes are listed on <a href="/paper">Paper run</a>.
      </p>
      <h2>Two followers</h2>
      <p>
        The replay is the one from <a href="/docs/scores">How scores are worked out</a>, run twice: for a pretend person who starts with ${SIZES[0]} and one who starts with ${SIZES[1].toLocaleString('en-US')}. An
        order under ${LEAST_ORDER} is skipped, so an agent that makes many tiny changes is followed less closely with the smaller sum.
      </p>
    </Doc>
  );
}
