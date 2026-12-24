// Every link of the footer, in one place. X, an email address and terms are left out until the owner gives them.
import { GITHUB } from './links.js';

export const COLUMNS = [
  { name: 'Product', links: [
    ['Spending limits', '/#spending-limits'], ['Market clock', '/#market-clock'], ['Agents', '/agents'],
    ['Paper run', '/paper'], ['Plain-language limits', '/#plain-language'],
  ] },
  { name: 'Developers', links: [
    ['Docs', '/docs'], ['Quick start', '/docs/quick-start'], ['Command line tool', '/docs/tools#terminal'],
    ['MCP server', '/docs/tools#mcp'], ['GitHub', GITHUB],
  ] },
  { name: 'Trust', links: [['Risks', '/docs/risks'], ['How scores work', '/docs/scores'], ['Verify it yourself', '/docs/contracts#verify']] },
];
