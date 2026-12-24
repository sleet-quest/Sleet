'use client';
import { useEffect, useState } from 'react';
import { countdown, marketWords } from '../../lib/market/words';
import { useNow } from '../../lib/use-now';
import { useSnow } from '../Snow';
import s from './Readout.module.css';

/** The real market state. It also decides how hard it snows. */
export default function Readout({ token }) {
  const now = useNow();
  const snow = useSnow();
  const state = now === null ? null : marketWords(now);
  const weather = state?.name;

  // Only when the phase changes, so another scene can borrow the weather in between.
  useEffect(() => {
    if (weather) snow.current?.setWeather(weather);
  }, [weather, snow]);

  return (
    <div className={s.row}>
      <dl className={s.list}>
        <div><dt>New York:</dt> <dd>{state ? state.market : '--'}</dd></div>
        <div>
          <dt>next bell in</dt> <dd><span role="timer" aria-live="off">{state?.nextBell ? countdown(state.nextBell - now) : '--:--:--'}</span></dd>
        </div>
        <div><dt>weather:</dt> <dd>{state?.known ? state.weather : '--'}</dd></div>
      </dl>
      {token && <Token address={token} />}
    </div>
  );
}

function Token({ address }) {
  const [said, setSaid] = useState('Copy address');
  useEffect(() => {
    if (said === 'Copy address') return;
    const id = setTimeout(() => setSaid('Copy address'), 2000);
    return () => clearTimeout(id);
  }, [said]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      setSaid('Address copied');
    } catch {
      setSaid('Could not copy');
    }
  };
  return (
    <p className={s.token}>
      <span title={address}>Token {address.slice(0, 6)}…{address.slice(-4)}</span>
      <button type="button" onClick={copy} aria-live="polite">{said}</button>
      <a href={`https://robinhoodchain.blockscout.com/token/${address}`} target="_blank" rel="noreferrer">View on Blockscout</a>
    </p>
  );
}
