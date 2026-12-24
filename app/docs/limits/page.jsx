import { formatEther, parseEther } from 'viem';
import Doc, { Table } from '../../../components/docs/Doc';
import { VERDICTS } from '../../../lib/contracts';
import { docMeta } from '../../../lib/docs/pages';
import { scaled } from '../../../lib/vault-rules';

export const metadata = docMeta('limits', 'What an agent may spend, what the clock does to it, and the order in which the vault checks.');

const POLICY = { perSpend: parseEther('0.01'), perDay: parseEther('0.02'), lifetime: parseEther('0.04'), frostBps: 5000, deepBps: 0 };
const eth = (v) => `${formatEther(v)} ETH`;
const rows = ['Thaw', 'Frost', 'Deep freeze'].map((name, phase) => [name, eth(scaled(POLICY.perSpend, POLICY, phase)), eth(scaled(POLICY.perDay, POLICY, phase)), eth(POLICY.lifetime)]);

export default function Page() {
  return (
    <Doc slug="limits" lead="The owner signs a limit for one agent and one asset. The vault checks every spend against it, and the market clock decides how much of it counts.">
      <h2>What a limit holds</h2>
      <dl>
        <div><dt>One spend</dt><dd>The most the agent can send at once while the market is open.</dd></div>
        <div><dt>One day</dt><dd>The most in one UTC day while the market is open. The day changes at 00:00 UTC, which is evening in New York.</dd></div>
        <div><dt>Total</dt><dd>The most over the whole life of the limit. The clock never changes this one.</dd></div>
        <div><dt>Kept overnight</dt><dd>The share of the first two that stays during frost, from 0 to 100%.</dd></div>
        <div><dt>Kept when shut</dt><dd>The share that stays during a deep freeze. It cannot be larger than the overnight share.</dd></div>
        <div><dt>End date</dt><dd>At most 365 days ahead. After it the agent can spend nothing.</dd></div>
      </dl>
      <p>One spend must fit in a day, and a day in the total, or the vault does not accept the limit.</p>
      <h2>What the clock does</h2>
      <Table caption="Example: 50% kept overnight, 0% kept when shut" head={['Phase', 'One spend', 'One day', 'Total']} rows={rows} />
      <p>
        What the agent has already spent today counts in full in every phase. In this example, an agent that spent 0.015 ETH while the market was open has
        nothing left once frost cuts the day to {eth(scaled(POLICY.perDay, POLICY, 1))}, until the UTC day changes.
      </p>
      <h2 id="who">Who may be paid</h2>
      <p>
        An agent can only pay addresses on its own list. The list counts for every asset the agent has a limit for. A new agent has an empty list, so it
        can pay nobody until the owner adds an address.
      </p>
      <h2 id="verdicts">The checks, in order</h2>
      <p>The vault stops at the first rule that says no. <code>check()</code> returns its number, and a refused spend carries the same number.</p>
      <Table caption="What check() returns" head={['Number', 'Meaning']} rows={VERDICTS.map(([, words], i) => [i, words])} />
      <h2 id="stop">Changing your mind</h2>
      <dl>
        <div><dt>Freeze the vault</dt><dd>No agent can spend. You can still withdraw.</dd></div>
        <div><dt>Freeze an agent</dt><dd>That one agent cannot spend. Its limits stay as they are for when you unfreeze it.</dd></div>
        <div><dt>Set a new limit</dt><dd>It replaces the old one for that asset. What was already spent keeps counting, both today and in total.</dd></div>
        <div><dt>Revoke an agent</dt><dd>All its limits and its whole list are void at once. If you add it again, it starts with nothing spent. An agent that was frozen stays frozen.</dd></div>
      </dl>
      <h2>Deposits and withdrawals</h2>
      <p>
        Anyone can send ETH to a vault, and only the owner can take it out. A vault turns away an ordinary ETH deposit that would put it above its cap. The cap does not
        count tokens. To add a token, send it to the vault’s address. The vault is unaudited, so deposit only what you can lose.
      </p>
      <p>These rules are in <code>contracts/3_SleetVaultFactory.sol</code>. If this page and the contract ever disagree, the contract is right.</p>
    </Doc>
  );
}
