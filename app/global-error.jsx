'use client';
import '../styles/tokens.css';
import './globals.css';

/** The last resort, for when the layout itself breaks: no wallet, no snow, nothing else that could fail. */
export default function GlobalError() {
  return (
    <html lang="en">
      <body>
        <title>This page broke · Sleet</title>
        <main style={{ maxWidth: '44ch', padding: '15vh 24px' }}>
          <h1>This page broke</h1>
          <p>Something on our side went wrong. The contracts run on the chain without this site, so a fault here changes nothing in a vault.</p>
          {/* a full load on purpose: the app that is running is the one that broke */}
          <p><a href="/" style={{ color: 'var(--gilt-300)' }}>Load the front page again</a></p>
        </main>
      </body>
    </html>
  );
}
