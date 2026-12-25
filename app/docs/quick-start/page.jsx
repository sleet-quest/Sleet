import Doc, { Code } from '../../../components/docs/Doc';
import { docMeta } from '../../../lib/docs/pages';
import { ENV_FILE, LOOK, SPEND } from '../../../lib/docs/samples';
import s from '../../../components/docs/docs.module.css';

export const metadata = docMeta('quick-start', 'Create a vault, give an agent a limit, and let it spend from its own machine with viem.');

export default function Page() {
  return (
    <Doc slug="quick-start" lead="Two people’s work: the owner makes a vault and sets a limit, the builder lets the agent spend inside it. They can be the same person with two wallets.">
      <h2>For the owner</h2>
      <ol>
        <li>Open <a href="/app">the app</a>, connect a wallet on Robinhood Chain and create a vault. The wallet that creates it owns it for good.</li>
        <li>Deposit a small amount of ETH. The contracts are unaudited, so deposit only what you can lose.</li>
        <li>Add the agent: its address, its limits, how much of them stays overnight and at weekends, and the addresses it may pay. That takes two transactions.</li>
      </ol>
      <h2>For the agent builder</h2>
      <p>
        Give the agent a new wallet of its own. The vault refuses to make its owner an agent. The agent pays its own network fees, so its wallet
        needs a little ETH. You need Node 20.9 or later and one package.
      </p>
      <Code label="Install viem">npm install viem</Code>
      <p>Put the settings in a file called <code>.env</code> next to your code, on the machine where the agent runs.</p>
      <Code label="The .env file">{ENV_FILE}</Code>
      <p className={s.note}>The key signs on that machine and goes nowhere else. Sleet never needs it: not this site, not the command line tool, not the MCP server. Anyone who asks you for it is not us.</p>
      <h3>1. Look, without a key</h3>
      <p>
        <code>available()</code> gives the most the agent could spend in one go right now. It does not look at who would be paid. <code>check()</code> does:
        it applies the same rules as a real spend and says which one would refuse it.
      </p>
      <Code label="look.mjs">{LOOK}</Code>
      <Code label="Run look.mjs">node --env-file=.env look.mjs</Code>
      <h3>2. Spend</h3>
      <p>The key comes from the environment and is never written in the code. This program sends a real transaction when you run it.</p>
      <Code label="spend.mjs">{SPEND}</Code>
      <Code label="Run spend.mjs">node --env-file=.env spend.mjs</Code>
      <p>
        A yes from <code>check()</code> is for that moment. A bell, another spend or the owner can change the answer before your transaction lands. Then the vault
        refuses with <code>Refused(verdict)</code>, no money leaves it, and the agent has only paid the network fee.
      </p>
      <h2>Verdict numbers</h2>
      <p>They are listed in the order the vault checks them on <a href="/docs/limits#verdicts">How limits work</a>.</p>
    </Doc>
  );
}
