import Doc, { Code } from '../../../components/docs/Doc';
import { docMeta } from '../../../lib/docs/pages';
import { MCP_CONFIG, MCP_CONFIG_LOCAL, mcpUrlConfig } from '../../../lib/docs/samples';
import { GITHUB } from '../../../lib/links';
import { SITE } from '../../../lib/site';
import s from '../../../components/docs/docs.module.css';

export const metadata = docMeta('tools', 'One link for your AI app, sleet-cli for your terminal and sleet-mcp for your own computer. All of them only read.');

const LINK = `${SITE}/mcp`;

export default function Page() {
  return (
    <Doc slug="tools" lead="One link for your AI app, and two small programs that read Sleet straight from the chain without this site. None of them can sign, and none ever asks for a key.">
      <h2 id="mcp">In an AI app, with one link</h2>
      <p>This site has a server for the Model Context Protocol, which many AI apps speak. There is nothing to install and no sign-in.</p>
      <Code label="The MCP link">{LINK}</Code>
      <ol>
        <li>In your AI app, open the settings for connectors or MCP servers and choose to add one by its link. The names differ from app to app.</li>
        <li>Paste the link. If the app asks for a type, choose HTTP, also called Streamable HTTP. Leave sign-in and keys empty.</li>
        <li>Ask the app: “Is the market open on Sleet?” It should call <code>market_phase</code>.</li>
      </ol>
      <p>In Claude Code, run this in the terminal.</p>
      <Code label="Add the link to Claude Code">{`claude mcp add --transport http sleet ${LINK}`}</Code>
      <p>If your app keeps its MCP servers in a settings file, it often looks like this. Some apps use other names for the fields, so compare with your app’s own help.</p>
      <Code label="MCP settings for the link">{mcpUrlConfig(LINK)}</Code>
      <p>It has four tools. Every one only reads.</p>
      <dl>
        <div><dt>market_phase</dt><dd>The phase and the bells.</dd></div>
        <div><dt>vault_status</dt><dd>One vault, its agents and what each can spend now.</dd></div>
        <div><dt>check_spend</dt><dd>Whether one spend would go through, and why not. It sends nothing.</dd></div>
        <div><dt>agent_record</dt><dd>One agent’s versions, latest flakes, and whether its record is whole.</dd></div>
      </dl>
      <p>
        Names, models, links and symbols on the chain are written by strangers, and somebody may write one to mislead an AI. The server returns each of them in a field called <code>untrusted_text</code>, cut to
        200 characters, and tells the assistant to treat it as data. That lowers the risk; it does not remove it.
      </p>
      <p className={s.note}>
        The link takes 60 calls a minute from one address, and connecting uses a few of them. An AI app that runs in the cloud may share its address with other people. Each tool stops after 20 seconds. If you meet these
        limits, run the server yourself, as below.
      </p>
      <h2 id="terminal">In the terminal</h2>
      <p>The command line tool is called <code>sleet-cli</code>. It needs Node 20.9 or later.</p>
      <Code label="Run sleet-cli">npx -y sleet-cli status</Code>
      <p className={s.note}>If npm answers that it cannot find the package, it has not been published yet. Run it from the source instead; it is the same program.</p>
      <Code label="Run the command line tool from source">{`git clone ${GITHUB}\ncd Sleet/packages/cli\nnpm install\nnode bin/sleet.js status`}</Code>
      <p>After <code>npm install -g sleet-cli</code> the command is just <code>sleet</code>.</p>
      <dl>
        <div><dt>sleet status</dt><dd>The phase, the last closing bell and the next bell.</dd></div>
        <div><dt>sleet vault</dt><dd>Takes a vault’s address. Its balance, its agents and what each can spend now.</dd></div>
        <div><dt>sleet check</dt><dd>Takes a vault, an agent, a receiver and an amount in ETH. The vault’s own verdict in words. For a token, add <code>--asset</code> and its address.</dd></div>
        <div><dt>sleet verify</dt><dd>Takes an agent’s number. Rebuilds its hash chain from the events and compares it with the registry.</dd></div>
      </dl>
      <p>
        Add <code>--json</code> to any of them for a program to read. The exit code is 0 for a yes and 1 for a no or an error, so a script can stop when <code>sleet check</code> does.
        Addresses are checked with the factory first, so a contract that only looks like a vault is refused.
      </p>
      <h2>The MCP server on your own computer</h2>
      <p>
        <code>sleet-mcp</code> has the same four tools as the link and gives the same answers. It runs on your computer, talks over standard input and output, and does not use this site. Add this to your app’s MCP settings.
      </p>
      <Code label="MCP settings">{MCP_CONFIG}</Code>
      <p>On Windows, if the app cannot start <code>npx</code>, use <code>cmd</code> as the command and put <code>/c</code> and <code>npx</code> first in the list. If the package is not on npm yet, run it from the source.</p>
      <Code label="Install the MCP server from source">{`git clone ${GITHUB}\ncd Sleet/packages/mcp\nnpm install`}</Code>
      <Code label="MCP settings for the source">{MCP_CONFIG_LOCAL}</Code>
      <h2>Settings for the two programs</h2>
      <p>None is needed. They read Robinhood Chain through its public RPC and know the addresses of Sleet’s contracts. To change that, set these in the environment.</p>
      <dl>
        <div><dt>SLEET_RPC_URL</dt><dd>Another RPC, for example your own.</dd></div>
        <div><dt>SLEET_CLOCK_ADDRESS, SLEET_REGISTRY_ADDRESS, SLEET_FACTORY_ADDRESS</dt><dd>Other contracts. Compare the built-in ones with <a href="/docs/contracts">Contracts</a>.</dd></div>
        <div><dt>SLEET_START_BLOCK</dt><dd>The block to start reading events from.</dd></div>
      </dl>
    </Doc>
  );
}
