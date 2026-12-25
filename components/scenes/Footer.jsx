import { clock, factory, registry } from '../../lib/contracts';
import { onBlockscout } from '../../lib/links';
import { COLUMNS } from '../../lib/site-footer';
import CopyAddress from '../CopyAddress';
import GitHubLink from '../GitHubLink';
import City from './City';
import FooterBackdrop from './FooterBackdrop';
import FooterStatus from './FooterStatus';
import s from './Footer.module.css';

const CONTRACTS = [['SleetClock', clock], ['SleetRegistry', registry], ['SleetVaultFactory', factory]];
const short = (address) => `${address.slice(0, 6)}…${address.slice(-4)}`;

/** The one footer, on every page. `city` puts the frozen city above it, on the landing page only; `now` is the server's time for it. */
export default function Footer({ city = false, now }) {
  return (
    <footer className={s.footer} data-city={city || undefined}>
      {city && <City now={now} />}
      <div className={s.body} data-snow={city ? undefined : '46'}>
        <div className={s.lead}>
          <a href="/" className={s.brand}><img src="/sleet-mark.webp" alt="" width="34" height="53" />Sleet</a>
          <p>When the market freezes, so does your agent.</p>
          <div className={s.doors}><a href="/app" className={s.open} data-snow="9">Open a vault</a><GitHubLink /></div>
        </div>
        <nav className={s.links} aria-label="Footer">
          {COLUMNS.map(({ name, links }) => (
            <section key={name} data-name={name}>
              <h2>{name}</h2>
              <ul>
                {links.map(([label, href]) => (
                  <li key={label}><a href={href} {...(href.startsWith('http') && { target: '_blank', rel: 'noreferrer' })}>{label}</a></li>
                ))}
              </ul>
            </section>
          ))}
          <section data-name="Contracts">
            <h2>Contracts</h2>
            <ul>
              {CONTRACTS.map(([name, { address }]) => (
                <li key={name} className={s.contract}>
                  <span>{name}</span>
                  {address ? (
                    <div>
                      <code title={address}>{short(address)}</code>
                      <CopyAddress address={address} name={name} className={s.copy} />
                      <a href={onBlockscout(address)} target="_blank" rel="noreferrer" aria-label={`${name} on Blockscout`}>Blockscout</a>
                    </div>
                  ) : <small>Not deployed yet</small>}
                </li>
              ))}
            </ul>
          </section>
        </nav>
        <FooterStatus />
        <p className={s.last}>© 2026 Sleet. Unaudited. Not financial advice. Not affiliated with Robinhood, NYSE, Nasdaq or Hyperliquid.</p>
      </div>
      {city && <FooterBackdrop />}
    </footer>
  );
}
