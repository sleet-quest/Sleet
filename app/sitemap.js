import { DOCS } from '../lib/docs/pages';
import { SITE } from '../lib/site';

export default function sitemap() {
  return ['/', '/agents', '/paper', ...DOCS.map((d) => d.href)].map((path) => ({ url: `${SITE}${path}` }));
}
