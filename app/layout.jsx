import { preload } from 'react-dom';
import '@fontsource-variable/anybody/wdth.css';
import '@fontsource-variable/instrument-sans';
import '@fontsource-variable/martian-mono';
import anybody from '@fontsource-variable/anybody/files/anybody-latin-wdth-normal.woff2';
import instrument from '@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2';
import martian from '@fontsource-variable/martian-mono/files/martian-mono-latin-wght-normal.woff2';
import '../styles/tokens.css';
import './globals.css';
import Enter from '../components/Enter';
import Snow from '../components/Snow';
import Opening from '../components/Opening';
import { openingScript } from '../lib/opening/script';
import { SITE } from '../lib/site';

const description = 'Vaults that tighten an AI agent’s spending limits when the market shuts.';
export const metadata = {
  metadataBase: new URL(SITE),
  title: 'Sleet',
  description,
  openGraph: { type: 'website', siteName: 'Sleet', title: 'Sleet', description },
  twitter: { card: 'summary_large_image' },
};
export const viewport = { themeColor: '#0f1b22' };

export default function Layout({ children }) {
  // all three at once, so the page is laid out once and not again for each font
  for (const font of [anybody, instrument, martian]) preload(font, { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' });
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: openingScript }} />
      </head>
      <body>
        <Snow>
          <Opening />
          {children}
          <Enter />
        </Snow>
      </body>
    </html>
  );
}
