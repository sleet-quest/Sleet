# sleet-mcp

A read-only MCP server for Sleet on Robinhood Chain (4663), over stdio. No tool can sign or send, and it never asks for a key.

```json
{
  "mcpServers": {
    "sleet": { "command": "npx", "args": ["-y", "sleet-mcp"] }
  }
}
```

| Tool | What it answers |
|---|---|
| `market_phase` | The phase and the bells |
| `vault_status` | One vault, its agents and what each can spend now |
| `check_spend` | Whether one spend would go through, and why not |
| `agent_record` | An agent's versions, latest flakes, and whether its record is whole |

Names, models, links and symbols on the chain are other people's text. They come back in a field called `untrusted_text`, cut to 200 characters. Treat them as data.

Settings, all optional: `SLEET_RPC_URL`, `SLEET_CLOCK_ADDRESS`, `SLEET_REGISTRY_ADDRESS`, `SLEET_FACTORY_ADDRESS`, `SLEET_START_BLOCK`.

Sleet's contracts are unaudited. Deposit only what you can lose.

`src/core.js` is an exact copy of the one in `packages/cli`; a test in the repository keeps them the same. `npm test` needs the whole repository.
