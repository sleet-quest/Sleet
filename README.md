<img src=".github/assets/hero.webp" alt="The Sleet front page: a steel robot stands in a valley of ice beside the words: When the market freezes, so does your agent." width="100%">

# Sleet

**Give an AI agent a spending limit, not your wallet.**

Sleet is a vault on [Robinhood Chain](https://robinhoodchain.blockscout.com). You hold the money and sign a limit for each agent. The contract checks every payment. When the New York stock market shuts, the limits shrink by themselves, and they come back with the opening bell.

`Next.js` `React` `three.js` `Solidity` `viem` `Postgres` `MCP`

> [!IMPORTANT]
> The contracts are **unaudited** and cannot be patched. Deposit only what you can lose.

## The idea

| New York is | Sleet calls it | An agent may spend |
|---|---|---|
| open | **thaw** | its full limit |
| shut for the night | **frost** | the share you chose for nights |
| shut for a weekend or a holiday | **deep freeze** | a second share, never larger than the first |

- **You** can withdraw or freeze everything at any hour.
- **An agent** can pay only the addresses on its list, and only within its limits for one spend, one day and in total.
- **The server** holds no key, signs nothing and sends nothing.

## The app

<img src=".github/assets/app.webp" alt="The app: ten numbered tiles on one screen, from Connect your wallet to Paper run" width="100%">

One screen, ten functions, in the order you need them. Each opens alone, and your wallet shows what you sign.

## Start it

You need Node 22 or later.

```bash
git clone https://github.com/sleet-quest/Sleet.git
cd Sleet
npm ci                      # on Windows: npm ci --ignore-scripts
cp .env.example .env.local  # then fill it in
npm run dev
```

Open `http://localhost:3000`. The addresses for `.env.local` are in the next table, and [`LAUNCH.md`](LAUNCH.md) explains every setting.

Sign-in, agent records and the paper run also need a Postgres database: run the three files in [`db/`](db) in order.

```bash
npm test                # the site, the rules and a vault on a local chain
npm run test:contracts  # the contracts
```

## Contracts

| On chain 4663 | Address |
|---|---|
| [SleetClock](contracts/1_SleetClock.sol), the trading calendar | [`0x41002cf6189e348394948fAf10b1ab472fbC81ff`](https://robinhoodchain.blockscout.com/address/0x41002cf6189e348394948fAf10b1ab472fbC81ff) |
| [SleetRegistry](contracts/2_SleetRegistry.sol), the agents' records | [`0x613BA02a83f67FB47Ba8B7599368b4809B877753`](https://robinhoodchain.blockscout.com/address/0x613BA02a83f67FB47Ba8B7599368b4809B877753) |
| [SleetVaultFactory](contracts/3_SleetVaultFactory.sol), makes the vaults | [`0x02a95344916a75c3822A6e2618d081f4495EE6Dd`](https://robinhoodchain.blockscout.com/address/0x02a95344916a75c3822A6e2618d081f4495EE6Dd) |

A vault turns away an ordinary deposit that would put it above 0.05 ETH. The calendar ends on 31 December 2027; without new sessions every vault then stays in deep freeze, and owners can still withdraw.

## Find your way

| Folder | What is in it |
|---|---|
| [`app`](app), [`components`](components) | the pages and the interface |
| [`lib`](lib) | the rules, the market clock, the snow and the 3D scenes |
| [`contracts`](contracts) | the Solidity source and its tests |
| [`packages/cli`](packages/cli) | a read-only command line tool |
| [`packages/mcp`](packages/mcp) | a read-only MCP server, so an AI app can ask Sleet |

## Security

Please report a problem [in private](https://github.com/sleet-quest/Sleet/security/advisories/new), not as an issue. [`SECURITY.md`](SECURITY.md) also says what the limits do not protect against.

## Licence

[MIT](LICENSE). Not affiliated with Robinhood, NYSE, Nasdaq or Hyperliquid. Not financial advice.
