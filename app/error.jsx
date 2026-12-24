'use client';
import Lost from '../components/Lost';
import app from '../components/app/app.module.css';

/** Shown when a page breaks. The error itself stays out of the page. */
export default function ErrorPage({ reset }) {
  return (
    <Lost title="This page broke">
      <p>Something on our side went wrong while showing this page. The contracts run on the chain without this site, so a fault here changes nothing in a vault.</p>
      <button type="button" className={app.solid} onClick={() => reset()}>Try again</button>
      <p><a href="/">Go to the front page</a></p>
    </Lost>
  );
}
