'use client';
import { useEffect } from 'react';
import { phaseAt } from '../../lib/market/clock';
import { useSnow } from '../Snow';
import s from './app.module.css';

/** The app's top bar. It also keeps the snow at its thinnest while the app is open.
    `Wallet` is the button: the app has it ready, the error pages load it when it is pressed. */
export default function Bar({ Wallet }) {
  const snow = useSnow();
  useEffect(() => {
    const id = setTimeout(() => snow.current?.setWeather('thaw'), 0); // the engine starts after this
    return () => {
      clearTimeout(id);
      snow.current?.setWeather(phaseAt(Math.floor(Date.now() / 1000)).name);
    };
  }, [snow]);
  return (
    <header className={s.bar}>
      <a href="/" className={s.brand}><img src="/sleet-mark.webp" alt="" width="22" height="34" />Sleet</a>
      <nav aria-label="App"><a href="/app">Vaults</a><a href="/agents">Agents</a><a href="/paper">Paper run</a><a href="/docs">Docs</a></nav>
      <Wallet className={s.wallet} />
    </header>
  );
}
