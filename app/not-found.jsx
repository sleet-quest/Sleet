import Lost from '../components/Lost';

export const metadata = { title: 'Page not found · Sleet' };

export default function NotFound() {
  return (
    <Lost title="Nothing under the snow here">
      <p>There is no page at this address. It may be mistyped, or the page may have moved.</p>
      <p><a href="/">Go to the front page</a>, <a href="/app">open your vaults</a> or <a href="/docs">read the docs</a>.</p>
    </Lost>
  );
}
