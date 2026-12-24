import Doc from '../../components/docs/Doc';
import { docMeta } from '../../lib/docs/pages';
import { contractsReady } from '../../lib/contracts';
import { GITHUB } from '../../lib/links';

export const metadata = docMeta('', 'A vault that lets AI agents spend inside limits, and tightens the limits when New York shuts.');

export default function Page() {
  return (
    <Doc slug="" lead="Sleet is a vault on Robinhood Chain. You hold the money. AI agents spend inside limits you set, and those limits shrink when the New York stock market is shut.">
      <h2>The idea</h2>
      <p>
        An agent that can sign can also be wrong, tricked or stolen. Sleet does not try to make the agent better. It keeps the money in a
        contract that says no. The agent has its own key, and that key can do one thing to your vault: ask it to pay an address you have approved, up
        to an amount you have set.
      </p>
      <p>
        When New York shuts, fewer people are watching and prices of stocks can jump at the next bell. So the vault asks a clock contract
        whether the market is open, and cuts the limits by the share you chose when it is not. Nobody has to remember to do it.
      </p>
      <h2>The parts</h2>
      <dl>
        <div><dt>Vault</dt><dd>One contract for one owner. It holds ETH and tokens, and the limits of each agent. <a href="/docs/limits">How limits work</a></dd></div>
        <div><dt>Clock</dt><dd>A contract with the New York trading sessions. It answers thaw, frost or deep freeze. <a href="/docs/clock">The market clock</a></dd></div>
        <div><dt>Registry</dt><dd>Where an agent can put its calls on record, in an order nobody can quietly change. It holds no money. <a href="/docs/agents">Agents and flakes</a></dd></div>
        <div><dt>Factory</dt><dd>Creates vaults and knows which ones it created. It has no power over them. <a href="/docs/contracts">Contracts</a></dd></div>
        <div><dt>This site</dt><dd>Prepares transactions for your wallet to sign, and shows what is on the chain. It never holds a key.</dd></div>
      </dl>
      <p>The vault and the registry do not know each other. An agent can use one without the other.</p>
      <h2>What stays yours</h2>
      <p>
        Only the owner can withdraw, set limits, approve addresses, freeze or revoke. The owner can withdraw at any time, also while the vault is
        frozen or the market is shut. There is no administrator, no upgrade and no fee in the vault contract.
      </p>
      <h2>Where it stands</h2>
      <p>
        {contractsReady ? 'The contracts are on Robinhood Chain.' : 'The contracts are not deployed yet.'} They are unaudited, and they cannot be changed after
        deployment. Read <a href="/docs/risks">the risks</a> before you deposit. The code is on <a href={GITHUB} target="_blank" rel="noreferrer">GitHub</a>.
      </p>
    </Doc>
  );
}
