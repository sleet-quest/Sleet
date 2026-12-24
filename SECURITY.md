# Security policy

**Sleet's contracts are unaudited and cannot be patched.** We tested them, and nobody independent has reviewed them. If a fault is found, each owner has to withdraw. Deposit only what you can lose.

## Report a problem

Please do not open a public issue, pull request or discussion about it.

Use GitHub's private vulnerability reporting: open the repository's **Security** tab and choose **Report a vulnerability**, or go straight to [the report form](https://github.com/sleet-quest/Sleet/security/advisories/new). Only the maintainers can read it.

Please say:

- what is affected: a contract, the site, the CLI or the MCP server
- the steps to repeat it, on a local chain if you can
- what somebody could do with it

Never put a private key, a recovery phrase or somebody else's data in a report. Do not test on vaults that are not yours.

## What is covered

The contracts at the addresses in the [README](README.md#contracts-on-robinhood-chain-4663), and the latest code on `main`: the site, `packages/cli` and `packages/mcp`.

## What the limits do and do not protect against

An agent, or somebody who stole its key, cannot spend more than the limits allow, pay an address that is not on its list, withdraw, or change its own limits.

The limits do not protect against:

- an agent that spends its whole limit badly
- a stolen or lost owner wallet
- several agents or assets that together spend more than any one limit
- two days' limits spent within minutes around midnight UTC
- trading that stops without warning, because the clock follows a calendar
- a fault in the contracts themselves

## Keys

No private key ever leaves the user's wallet. The site never asks for one, and the server never holds one, signs or sends a transaction. An agent signs with its own key, on its own machine. Anybody who asks you for a key is not us.
