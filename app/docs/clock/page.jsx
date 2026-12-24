import Doc, { Table } from '../../../components/docs/Doc';
import calendar from '../../../data/sessions.json';
import { docMeta } from '../../../lib/docs/pages';
import { bellWords } from '../../../lib/vault/words';
import { marketWords, newYork, timeWords } from '../../../lib/market/words';

export const metadata = docMeta('clock', 'Thaw, frost and deep freeze: how the vault knows whether New York is open.');
export const dynamic = 'force-dynamic';

const { opens, closes } = calendar;
const early = closes.map((close, i) => ({ close, open: opens[i] })).filter(({ open, close }) => close - open < 6.5 * 3600);

export default function Page() {
  const now = Math.floor(Date.now() / 1000);
  const m = marketWords(now);
  return (
    <Doc slug="clock" lead="A contract holds the New York trading sessions. Every vault asks it for the phase in the same transaction as a spend.">
      <h2>Three phases</h2>
      <dl>
        <div><dt>Thaw</dt><dd>The exchange is open. Limits count in full.</dd></div>
        <div><dt>Frost</dt><dd>The exchange is shut, and the next session opens 24 hours or less after the last one closed. An ordinary night.</dd></div>
        <div><dt>Deep freeze</dt><dd>A longer gap, such as a weekend or a holiday, or any time the calendar does not cover.</dd></div>
      </dl>
      <p>
        When this page was loaded, the calendar said <b>{m.weather}</b>: the market is {m.market}.
        {m.nextBell ? ` The next bell is at ${bellWords(m.nextBell, now)}.` : ' It has no later session.'}
      </p>
      <h2>The calendar</h2>
      <p>
        It holds {opens.length} regular sessions, from {newYork(opens[0]).date} to {newYork(closes.at(-1)).date}, with NYSE holidays left out. Before-hours and after-hours trading count as shut.
        These are the days in it that close early.
      </p>
      <Table caption="Early closes, New York time" head={['Day', 'Closing bell']} rows={early.map(({ close }) => [newYork(close).date, timeWords(newYork(close).minutes)])} />
      <h2>Who can change it</h2>
      <p>
        The clock has an owner, who can add sessions after the last one and hand the ownership to someone else. The contract has no way to remove or rewrite a session.
        A closing on short notice, such as a day of mourning, can therefore not be entered: the clock would still say thaw.
      </p>
      <p>
        If nobody adds sessions in time, the calendar runs out and every vault goes into deep freeze. Agents then keep only their deep freeze share. Owners can still withdraw.
      </p>
      <h2>Ask it yourself</h2>
      <p>
        <code>phase()</code> returns 0, 1 or 2 for thaw, frost and deep freeze. <code>phaseAt(t)</code> takes a time in unix seconds and also returns the last closing bell and the next bell, with
        0 where there is none. While the market is open, the next bell is the closing one. <code>sleet status</code> prints the same in words: see <a href="/docs/tools">Command line and MCP</a>.
      </p>
    </Doc>
  );
}
