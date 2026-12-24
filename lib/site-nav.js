// Every link of the site header, in one place.
import { GITHUB } from './links.js';

export const FEATURES = [
  { name: 'Spending limits', line: 'Per spend, per day and in total', href: '/#spending-limits' },
  { name: 'Market clock', line: 'Limits shrink when New York shuts', href: '/#market-clock' },
  { name: 'Allowed addresses', line: 'An agent pays only these', href: '/#allowed-addresses' },
  { name: 'Freeze and revoke', line: 'Stop an agent at once', href: '/#freeze' },
  { name: 'Plain-language limits', line: 'Type it, check it, sign it', href: '/#plain-language' },
  { name: 'Agent records', line: 'Every call kept on chain', href: '/#agent-records' },
];
export const DEVELOPERS = [
  { name: 'Quick start', href: '/docs/quick-start' },
  { name: 'Contracts', href: '/docs/contracts' },
  { name: 'Command line tool', href: '/docs/tools#terminal' },
  { name: 'MCP server', href: '/docs/tools#mcp' },
  { name: 'GitHub', href: GITHUB, out: true },
];
/** Left to right. An entry with `links` is a menu. */
export const NAV = [
  { name: 'Features', links: FEATURES },
  { name: 'How it works', href: '/#how' },
  { name: 'Agents', href: '/agents' },
  { name: 'Paper run', href: '/paper' },
  { name: 'Docs', href: '/docs' },
  { name: 'Developers', links: DEVELOPERS },
];

/** aria-current for a link on the page at `path`: "page" on the page itself, "true" on the pages below it. */
export function current(href, path) {
  if (href.includes('#') || href.startsWith('http')) return undefined;
  if (path === href) return 'page';
  return path.startsWith(`${href}/`) ? 'true' : undefined;
}
