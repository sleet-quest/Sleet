<div align="center">

<img src="public/sleet-mark.webp" alt="Sleet logo: three ice crystals on a copper base" width="72">

# Sleet

**When the market freezes, so does your agent.**

[Docs](app/docs) · [Contracts](contracts) · [CLI](packages/cli) · [MCP](packages/mcp)

[![Chain: Robinhood Chain 4663](https://img.shields.io/badge/chain-Robinhood%20Chain%204663-24525f)](#contracts-on-robinhood-chain-4663)
[![Contracts licence: MIT](https://img.shields.io/badge/contracts%20licence-MIT-24525f)](contracts/LICENSE)
[![Node 20.9 or later](https://img.shields.io/badge/node-%E2%89%A5%2020.9-24525f)](package.json)
[![Status: unaudited](https://img.shields.io/badge/status-unaudited-96480f)](#security)

</div>

<img src=".github/assets/hero.webp" alt="The Sleet front page: the headline, falling snow and a steel robot in a valley of ice, with the New York market status along the bottom" width="100%">

<table>
  <tr>
    <td width="50%"><img src=".github/assets/limit-block.webp" alt="A block of ice at half the height of its gilt outline, labelled 0.0100 of 0.0100 ETH left today"></td>
    <td width="50%"><img src=".github/assets/frozen-city.webp" alt="A city of ice towers around a tall clock tower at night, most windows dark"></td>
  </tr>
  <tr>
    <td>Example: overnight, half of a daily limit is left. The outline is the limit while New York is open.</td>
    <td>The city in the footer. Its windows follow the New York market.</td>
  </tr>
</table>

## What it is

Sleet is a vault on Robinhood Chain for people who let an AI agent spend money. One owner holds the funds and signs a limit for each agent: how much per spend, per day and in total, until when, and to which addresses. The vault checks every payment against that limit on chain. When the New York stock market shuts, the limit shrinks by itself, and it comes back with the opening bell.

## How it works

| Phase | When | What happens to the limit |
|---|---|---|
| **Thaw** | The New York exchange is in its regular session. | The limits per spend and per day count in full. |
| **Frost** | The exchange is shut, and the gap between the two sessions is 24 hours or less. An ordinary night. | Both shrink to the overnight share the owner chose, from 0 to 100%. |
| **Deep freeze** | A longer gap, such as a weekend or a holiday, or any time the calendar does not cover. | Both shrink to a second share, which cannot be larger than the overnight one. |

The total limit never changes with the phase. What the agent already spent today counts in full in every phase. The owner can withdraw at any time.

```mermaid
flowchart LR
    owner["Owner sets limits"] --> ask["Agent asks to spend"]
    ask --> clock["Vault reads the clock"]
    clock --> checks{"Every check passes?"}
    checks -- Yes --> pays["Vault pays"]
    checks -- No --> refuses["Vault refuses, no money moves"]
```

The checks run in a fixed order: vault frozen, agent frozen, no limit set, expired, receiver not on the list, zero amount, over the limit for one spend, for the day, in total, and balance too low. The first one that fails is the answer.

## Features

- **[Spending limits](app/docs/limits/page.jsx)**: three at once, for one spend, one UTC day and the total. The smallest one that is left decides.
- **[Allowed addresses](contracts/3_SleetVaultFactory.sol)**: an agent can pay only the addresses the owner put on its list.
- **[Freeze and revoke](contracts/3_SleetVaultFactory.sol)**: freezing stops an agent, or the whole vault, until the owner undoes it. Revoking voids all of an agent's limits and its list.
- **[Plain-language limits](lib/assist-parse.js)**: type the limit as a sentence, check the numbers it fills in, then sign.
- **[Agent records](app/docs/agents/page.jsx)**: each call an agent logs holds the hash of the one before it, so a missing or changed call shows.
- **[Market clock](app/docs/clock/page.jsx)**: a contract holds the New York trading sessions, and every vault asks it in the same transaction as the spend.

## Contracts on Robinhood Chain (4663)

| Contract | Address | Purpose |
|---|---|---|
| [SleetClock](contracts/1_SleetClock.sol) | [`0x41002cf6189e348394948fAf10b1ab472fbC81ff`](https://robinhoodchain.blockscout.com/address/0x41002cf6189e348394948fAf10b1ab472fbC81ff) | Holds the trading sessions and tells the phase. |
| [SleetRegistry](contracts/2_SleetRegistry.sol) | [`0x613BA02a83f67FB47Ba8B7599368b4809B877753`](https://robinhoodchain.blockscout.com/address/0x613BA02a83f67FB47Ba8B7599368b4809B877753) | Registers agents and records their calls. Holds no money. |
| [SleetVaultFactory](contracts/3_SleetVaultFactory.sol) | [`0x02a95344916a75c3822A6e2618d081f4495EE6Dd`](https://robinhoodchain.blockscout.com/address/0x02a95344916a75c3822A6e2618d081f4495EE6Dd) | Creates vaults, at most 10 for each wallet. |

Each vault is its own `SleetVault` contract with its own address. Before you trust one, ask the factory's `isVault(address)`.

> [!WARNING]
> **The contracts are unaudited and cannot be patched.** There is no upgrade and no way to pause all vaults. If a fault is found, each owner has to withdraw. A vault turns away an ordinary ETH deposit that would put it above **0.05 ETH**. That cap does not count tokens, and ETH can be forced past it. Deposit only what you can lose.

The calendar in the clock ends on 31 December 2027. If nobody adds sessions by then, every vault stays in deep freeze. Owners can still withdraw.

## Architecture

| Part | Technology | Folder |
|---|---|---|
| Site | Next.js 16 App Router, React 19, JavaScript, CSS Modules, three.js | [`app/`](app), [`components/`](components), [`lib/`](lib) |
| Wallet | wagmi, viem, Reown AppKit | [`lib/wallet/`](lib/wallet) |
| Contracts | Solidity 0.8.28 | [`contracts/`](contracts), [`data/abi/`](data/abi) |
| Database | Postgres on Neon, plain SQL, a limited role for the site | [`db/`](db), [`lib/server/db.js`](lib/server/db.js) |
| Indexer | viem; reads contract events into Postgres, on a daily cron and when the copy is old | [`lib/server/indexer.js`](lib/server/indexer.js) |
| Prices | Hyperliquid's public API | [`lib/server/prices.js`](lib/server/prices.js) |
| Assistant | Fixed rules, and a local Ollama model if you set one | [`lib/server/assist.js`](lib/server/assist.js) |
| CLI | Node and viem, read-only | [`packages/cli/`](packages/cli) |
| MCP | Model Context Protocol server, read-only, over stdio and at `/mcp` on the site | [`packages/mcp/`](packages/mcp), [`app/mcp/`](app/mcp) |

## Run it locally

You need **Node 20.9 or later** for the site, and **Node 22 or later** to run the tests.

1. Get the code and install it.

   ```bash
   git clone https://github.com/sleet-quest/Sleet.git
   cd Sleet
   npm ci
   ```

   **On Windows**, `npm ci` stops with `'TARGET_TOOL' is not recognized`. The install script of `@foundry-rs/anvil`, a test tool, is written for a Unix shell. Skip the install scripts instead. The site and all the tests work without them:

   ```bash
   npm ci --ignore-scripts
   ```

2. Copy the settings file, then fill in `.env.local`. Git ignores that file.

   ```bash
   cp .env.example .env.local
   ```

3. Set up the database. In the SQL Editor of your own [Neon](https://neon.com) project, run these in order:

   1. [`db/01_schema.sql`](db/01_schema.sql) makes the tables and the locks.
   2. [`db/02_app_role.sql`](db/02_app_role.sql) makes the role `sleet_app`. Put your own long password in the editor first, never in the file.
   3. [`db/03_check_locks.sql`](db/03_check_locks.sql) checks the locks. Every row must say `ok = true`.

   Set `DATABASE_URL` to the pooled connection string of `sleet_app`, then check it:

   ```bash
   node --env-file=.env.local scripts/check-db.mjs
   ```

4. Start the site and open `http://localhost:3000`.

   ```bash
   npm run dev
   ```

Without a database the pages still open, but sign-in, agent records, the paper run, the assistant and `/mcp` do not work.

### Settings

Names that start with `NEXT_PUBLIC_` reach the browser. Never put a secret in one.

| Variable | What it is for |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | The site's own address, with no slash at the end |
| `NEXT_PUBLIC_REOWN_PROJECT_ID` | Reown project, for connecting wallets |
| `NEXT_PUBLIC_RPC_URL` | Public RPC of Robinhood Chain |
| `NEXT_PUBLIC_CLOCK_ADDRESS` | SleetClock, from the table above |
| `NEXT_PUBLIC_REGISTRY_ADDRESS` | SleetRegistry, from the table above |
| `NEXT_PUBLIC_FACTORY_ADDRESS` | SleetVaultFactory, from the table above |
| `NEXT_PUBLIC_START_BLOCK` | The block the indexer starts from; it is in [`LAUNCH.md`](LAUNCH.md) |
| `NEXT_PUBLIC_TOKEN_ADDRESS` | Optional. Leave it empty: there is no token |
| `DATABASE_URL` | Secret. Pooled Postgres connection string of `sleet_app` |
| `RATE_LIMIT_SECRET` | Secret. Long random text that hides visitors' addresses in the rate limits |
| `CRON_SECRET` | Secret. Long random text that protects `/api/cron/index` |
| `RPC_URL` | Optional, secret. Your own RPC for the server |
| `NEON_AUTH_JWKS_URL` | Neon Auth, only for the operator page `/ops` |
| `NEON_DATA_API_URL` | Only for `scripts/check-data-api.mjs` |
| `OPS_EMAILS` | Who may open `/ops`; commas between several |
| `OLLAMA_URL` | Optional. A local model for the assistant |
| `OLLAMA_MODEL` | Optional. The name of that model |
| `OLLAMA_ACCESS_ID` | Optional. Cloudflare Access id, if the model is behind a tunnel |
| `OLLAMA_ACCESS_SECRET` | Optional, secret. Goes with the id |

[`LAUNCH.md`](LAUNCH.md) explains how to put the site live, check it and roll back.

## Tests

| Command | What it covers |
|---|---|
| `npm test` | The site: spending rules, market clock, amounts, the assistant, sign-in and database locks, indexer, scores, paper run, the `/mcp` endpoint, and the code samples in the docs. It also runs a whole vault from creation to withdrawal on a local chain. |
| `npm run test:contracts` | Compiles the contracts, then tests the clock, factory, vault and registry on a local chain: the deposit cap, limits in each phase, freeze, revoke, expiry, reentrancy and unusual tokens. It rewrites `data/abi/`, which should show no change in its content. |
| `npm run build` | The production build. |
| `npm ci`, then `npm test` in `packages/cli` or `packages/mcp` | Each package against the real contracts on a local chain. Install the root first. |

The tests need no wallet, no Neon project and no `.env.local`.

## CLI and MCP

Both only read. They cannot sign, and they never ask for a key. **They are not on npm yet**, so run them from this repository. Neither needs the root install.

**CLI.** Ask the contract for the phase and the next bell:

```bash
cd packages/cli
npm ci
node bin/sleet.js status
```

[`packages/cli`](packages/cli) lists the other commands: `vault`, `check` and `verify`.

**MCP.** Install it with `npm ci` in `packages/mcp`, then add it to the MCP settings of your AI app with the full path on your computer:

```json
{
  "mcpServers": {
    "sleet": { "command": "node", "args": ["/full/path/to/Sleet/packages/mcp/bin/sleet-mcp.js"] }
  }
}
```

Then ask the app: "Is the market open on Sleet?" [`packages/mcp`](packages/mcp) lists the four tools.

## Security

**The contracts are unaudited.** We tested them, and nobody independent has reviewed them.

**What the limits do.** An agent, or somebody who stole its key, cannot spend more than the limits allow, pay an address that is not on its list, withdraw, or change its own limits.

**What they do not do.**

- They do not judge a payment. An agent can spend its whole limit badly.
- They do not hold back the owner. A stolen owner wallet can take everything, and a lost one cannot be recovered.
- They do not add up. Each agent and each asset has its own limits.
- The day changes at midnight UTC, so two days' limits can be spent within minutes around it.
- The clock follows a calendar, not the exchange. If trading stops without warning, it still says thaw.
- They do not protect against a fault in the contracts themselves.

**Keys.** No private key ever leaves the user's wallet. The site never asks for one, and the server never holds one, signs or sends a transaction. An agent signs with its own key, on its own machine.

**Found a problem?** Please do not open a public issue. Use [private vulnerability reporting](https://github.com/sleet-quest/Sleet/security/advisories/new) on GitHub. [`SECURITY.md`](SECURITY.md) says what to put in it.

## Folder map

```text
app/          pages, docs and API routes
components/   the interface: scenes, vault app, agents, docs
contracts/    the Solidity source and its tests
data/         ABIs and the trading calendar
db/           the three SQL files
lib/          rules, market clock, snow, 3D scenes, wallet
lib/server/   database, indexer, prices, assistant, MCP endpoint
packages/     sleet-cli and sleet-mcp
public/       logos and still pictures
scripts/      database checks and the city stills
styles/       colour and size tokens
tests/        the site's tests
```

## Licence

The MIT licence covers [`contracts/`](contracts/LICENSE) and `packages/` ([CLI](packages/cli/LICENSE), [MCP](packages/mcp/LICENSE)). The website code has no open licence yet.

Not affiliated with Robinhood, NYSE, Nasdaq or Hyperliquid. Not financial advice.
