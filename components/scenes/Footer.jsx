import { clock, contractsReady, factory, registry } from '../../lib/contracts';
import { GITHUB, onBlockscout } from '../../lib/links';
import s from './Footer.module.css';

const PAGES = [['App', '/app'], ['Agents', '/agents'], ['Paper run', '/paper'], ['Docs', '/docs']];
const CONTRACTS = [['Clock', clock], ['Registry', registry], ['Vault factory', factory]];

/** The deepest bank on the site. The snow engine keeps adding to it while the footer is on screen. */
export default function Footer() {
  return (
    <footer className={s.footer} data-snow="46">
      <a href="/" className={s.brand}><img src="/sleet-mark.webp" alt="" width="34" height="53" />Sleet</a>
      <nav aria-label="Footer">
        <ul>{PAGES.map(([name, href]) => <li key={href}><a href={href}>{name}</a></li>)}</ul>
        <ul>
          <li><a href={GITHUB} target="_blank" rel="noreferrer">GitHub</a></li>
          {contractsReady && CONTRACTS.map(([name, { address }]) => (
            <li key={name}><a href={onBlockscout(address)} target="_blank" rel="noreferrer">{name} on Blockscout</a></li>
          ))}
        </ul>
      </nav>
      <p>Sleet is not affiliated with Robinhood, NYSE, Nasdaq or Hyperliquid. Unaudited. Not financial advice.</p>
    </footer>
  );
}
