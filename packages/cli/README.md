# sleet-cli

Reads Sleet vaults, the market clock and agent records on Robinhood Chain (4663). It is read-only: it cannot sign, and it never asks for a key.

```
npx -y sleet-cli status

sleet status                               the phase, the last closing bell and the next bell
sleet vault <address>                      balance, agents, and what each can spend now
sleet check <vault> <agent> <to> <amount>  would this spend go through? exit code 0 for yes, 1 for no
sleet verify <agentId>                     rebuilds an agent's hash chain and compares it with the registry
```

`--json` works with every command. `sleet check` takes `--asset <address>` for a token instead of ETH. Any error ends with exit code 1.

Settings, all optional: `SLEET_RPC_URL`, `SLEET_CLOCK_ADDRESS`, `SLEET_REGISTRY_ADDRESS`, `SLEET_FACTORY_ADDRESS`, `SLEET_START_BLOCK`.

Sleet's contracts are unaudited. Deposit only what you can lose.

`npm test` needs the whole repository, because the tests run the real contracts on a local chain.
