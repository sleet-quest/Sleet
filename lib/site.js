// The site's own address, for links that must be whole. Safe in the browser and on the server.
export const SITE = new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').origin;
