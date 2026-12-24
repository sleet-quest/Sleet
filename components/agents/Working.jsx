import { localTime } from '../../lib/vault/words';
import app from '../app/app.module.css';
import s from './agents.module.css';

const utc = (seconds) => localTime(seconds, 'en-GB', 'UTC');
const share = (bps) => `${bps / 100}%`;
const Table = ({ head, rows, label }) => (
  <div className={s.scroll} tabIndex={0} role="region" aria-label={label}>
    <table className={s.plainTable}>
      <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
      <tbody>{rows.map(([key, ...row]) => <tr key={key}>{row.map((v, i) => <td key={head[i]}>{v}</td>)}</tr>)}</tbody>
    </table>
  </div>
);

/** Every number behind the score, so it can be worked out again by hand. */
export default function Working({ workings: { from, to, hours, changes, waiting } }) {
  return (
    <details className={s.working}>
      <summary>Show the working</summary>
      <ul className={app.facts}>
        <li>It runs from {utc(from)} to {utc(to)}, at most 30 days, and starts at 1.</li>
        <li>A flake sets the share for one symbol from its moment on, at the price we found. Shares are held steady until the next flake. If they would pass 100%, the newest is cut to what is left.</li>
        <li>Each change costs 0.10% of the amount moved. The rest is cash and earns nothing. Shares from before the first hour are carried in at no cost.</li>
        <li>Each hour, the value grows by the sum of share times price change. Prices are the closes of Hyperliquid’s 1 hour candles for stock perps, which can differ from the stock itself.</li>
        <li>Net is the last value minus 1. Worst fall is the largest drop from a peak. Score is net divided by the worst fall, or by 1% if that is larger. It needs 7 days and 5 priced flakes.</li>
        {waiting > 0 && <li>{waiting} {waiting === 1 ? 'flake has' : 'flakes have'} no price yet and {waiting === 1 ? 'is' : 'are'} left out.</li>}
      </ul>
      <h3>Changes</h3>
      <Table
        label="Changes" head={['Flake', 'Time', 'Symbol', 'Wanted', 'Given', 'Price', 'Cost', 'Value after']}
        rows={changes.map((c) => [c.idx, c.idx, utc(c.at), c.symbol, share(c.wanted), share(c.share), c.price, c.cost.toFixed(6), c.value.toFixed(6)])}
      />
      <h3>Hours</h3>
      <Table
        label="Hours" head={['Hour', 'Value', 'S&P 500', 'Shares and prices']}
        rows={hours.map(([at, value, index, held]) => [at, utc(at), value.toFixed(6), index === null ? 'no price' : index.toFixed(6),
          Object.entries(held).map(([symbol, [bps, price]]) => `${symbol} ${share(bps)} at ${price ?? 'no price'}`).join(', ') || 'all cash'])}
      />
    </details>
  );
}
