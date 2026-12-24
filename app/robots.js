import { SITE } from '../lib/site';

export default function robots() {
  return {
    // "/app" alone would also hide /apple-icon.png
    rules: { userAgent: '*', disallow: ['/app$', '/app?', '/app/', '/ops', '/api/'] },
    sitemap: `${SITE}/sitemap.xml`,
  };
}
