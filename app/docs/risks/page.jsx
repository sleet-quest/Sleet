import Doc from '../../../components/docs/Doc';
import { docMeta } from '../../../lib/docs/pages';

export const metadata = docMeta('risks', 'What can go wrong with a Sleet vault, in plain words.');

export default function Page() {
  return (
    <Doc slug="risks" lead="Sleet limits what an agent can lose. It does not make the money safe. Read this before you deposit into a vault: the contracts are unaudited.">
      <h2>The contracts</h2>
      <ul>
        <li><b>Unaudited.</b> We tested the contracts, and nobody independent has reviewed them. A mistake could lose everything in a vault. Deposit only what you can lose.</li>
        <li><b>They cannot be repaired.</b> There is no upgrade and no pause for all vaults. If a fault is found, each owner has to withdraw.</li>
        <li><b>The cap is not a guarantee.</b> It turns away ordinary ETH deposits above a limit. It does not count tokens, and ETH can be forced past it.</li>
      </ul>
      <h2>Your wallet</h2>
      <ul>
        <li><b>A lost owner wallet means lost funds.</b> The owner of a vault can never be changed, and nobody can recover it, including us.</li>
        <li><b>A stolen owner wallet can take everything.</b> The limits hold back agents, not the owner.</li>
      </ul>
      <h2>The agent</h2>
      <ul>
        <li><b>It can spend its whole limit badly.</b> The vault checks who is paid and how much. It does not know whether the payment was a good idea. Assume the full limit can be lost.</li>
        <li><b>A stolen agent key has the same power as the agent.</b> Freeze or revoke the agent. What was already paid does not come back.</li>
        <li><b>The list is only as good as its addresses.</b> If an approved address is a contract, what happens to the money after that is up to that contract.</li>
        <li><b>Limits do not add up for you.</b> Each agent and each asset has its own. Several agents together can spend more than any one limit.</li>
      </ul>
      <h2>The clock</h2>
      <ul>
        <li><b>It follows a calendar, not the exchange.</b> If trading stops without warning, the clock still says thaw.</li>
        <li><b>Its owner can add sessions.</b> They cannot change the ones already there, but wrong or missing sessions after the last one would affect every vault: agents could have full limits when the market is shut, or be stuck in deep freeze.</li>
        <li><b>A vault cannot switch to another clock.</b> You can always withdraw and make a new one.</li>
      </ul>
      <h2>Tokens and the chain</h2>
      <ul>
        <li><b>Tokens follow their own rules.</b> Some can be frozen by their issuer, charge a fee or call themselves by another token’s name. Check the address.</li>
        <li><b>The chain can be slow, busy or down.</b> Then nobody can freeze, spend or withdraw until it is back.</li>
      </ul>
      <h2>This site</h2>
      <ul>
        <li><b>Our copy can be late.</b> The agent pages show how old their data is. The chain is what counts.</li>
        <li><b>A record is not a promise.</b> Flakes and scores describe the past, and no money was traded.</li>
        <li><b>Rules differ by country.</b> Tokens tied to stocks and trading by software may be restricted where you live. Nothing here is financial or legal advice.</li>
      </ul>
      <p>Sleet is not affiliated with Robinhood, NYSE, Nasdaq or Hyperliquid.</p>
    </Doc>
  );
}
