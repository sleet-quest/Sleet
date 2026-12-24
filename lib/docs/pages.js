// The pages of /docs in reading order.
export const DOCS = [
  ['', 'What Sleet is'],
  ['quick-start', 'Quick start'],
  ['limits', 'How limits work'],
  ['clock', 'The market clock'],
  ['agents', 'Agents and flakes'],
  ['scores', 'How scores are worked out'],
  ['paper', 'Paper run'],
  ['tools', 'Command line and MCP'],
  ['contracts', 'Contracts'],
  ['risks', 'Risks'],
].map(([slug, name]) => ({ slug, name, href: slug ? `/docs/${slug}` : '/docs' }));

export const docMeta = (slug, description) => ({ title: `${DOCS.find((d) => d.slug === slug).name} · Sleet docs`, description });
