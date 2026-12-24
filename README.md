# Sleet
When the market freezes, so does your agent

- The site is a Next.js app in this folder. Its docs are at `/docs`.
- `packages/cli` is `sleet-cli`, a read-only command line tool.
- `packages/mcp` is `sleet-mcp`, a read-only MCP server. The site serves the same tools at `/mcp`, from the same code.
- `LAUNCH.md` is how to put the site live, check it and roll back.

Both packages stand alone: `npm ci` here does not install them. The contracts are unaudited.
