'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { phaseAt } from '../lib/market/clock';
import { current, NAV } from '../lib/site-nav';
import GitHubLink from './GitHubLink';
import { useSnow } from './Snow';
import SnowSwitch from './SnowSwitch';
import s from './SiteHeader.module.css';

const LINGER = 180; // ms a menu stays when the pointer slips off it
const WIDE = '(min-width: 960px)';
const REACH = 'a[href], button:not([disabled])';

const NavLink = ({ link, path, ...rest }) => (
  <a href={link.href} aria-current={current(link.href, path)} {...rest}>
    <span>{link.name}</span>{link.line && <small>{link.line}</small>}
  </a>
);

/** The one header of the site. `Wallet` is the button: the app has it ready, the other pages load it when it is pressed. */
export default function SiteHeader({ Wallet }) {
  const path = usePathname() ?? '';
  const snow = useSnow();
  const id = useId();
  const nav = useRef(null);
  const menu = useRef(null); // the phone's button
  const sheet = useRef(null); // the phone's panel
  const linger = useRef(0);
  const [open, setOpen] = useState(null); // { name, by } of the open menu, by 'press' or 'hover'
  const [full, setFull] = useState(false);
  const front = path === '/';

  // Away from the front page people read and sign, so the snow is at its thinnest there.
  useEffect(() => {
    if (front) return undefined;
    const wait = setTimeout(() => snow.current?.setWeather('thaw'), 0); // the engine starts after this
    return () => {
      clearTimeout(wait);
      snow.current?.setWeather(phaseAt(Math.floor(Date.now() / 1000)).name);
    };
  }, [snow, front]);

  useEffect(() => {
    if (!open) return undefined;
    const outside = (e) => { if (!nav.current.contains(e.target)) setOpen(null); };
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      // only when the focus is in the menu; a menu opened by the pointer must not steal it
      const box = nav.current.querySelector(`[data-menu="${open.name}"]`);
      if (box.contains(document.activeElement)) box.querySelector('button').focus();
      setOpen(null);
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  useEffect(() => () => clearTimeout(linger.current), []);

  // The phone's panel: the page behind it neither scrolls nor takes the focus.
  useEffect(() => {
    if (!full) return undefined;
    const root = document.documentElement;
    const button = menu.current;
    const behind = [...document.querySelectorAll('main, footer')];
    const wide = window.matchMedia(WIDE);
    const close = () => setFull(false);
    root.style.overflow = 'hidden';
    behind.forEach((el) => { el.inert = true; });
    sheet.current.querySelector('a').focus();
    const onKey = (e) => {
      if (e.key === 'Escape') {
        close();
        button.focus();
        return;
      }
      if (e.key !== 'Tab') return;
      const stops = [button, ...sheet.current.querySelectorAll(REACH)].filter((el) => el.getClientRects().length);
      const at = stops.indexOf(document.activeElement);
      const next = at + (e.shiftKey ? -1 : 1);
      if (at >= 0 && next >= 0 && next < stops.length) return;
      e.preventDefault();
      stops[e.shiftKey ? stops.length - 1 : 0].focus();
    };
    document.addEventListener('keydown', onKey);
    wide.addEventListener('change', close);
    return () => {
      root.style.overflow = '';
      behind.forEach((el) => { el.inert = false; });
      document.removeEventListener('keydown', onKey);
      wide.removeEventListener('change', close);
    };
  }, [full]);

  const press = (name) => () => setOpen(open?.name === name && open.by === 'press' ? null : { name, by: 'press' });
  const enter = (name) => (e) => {
    if (e.pointerType !== 'mouse') return;
    clearTimeout(linger.current);
    if (open?.name !== name) setOpen({ name, by: 'hover' });
  };
  const leave = (e) => {
    if (e.pointerType !== 'mouse') return;
    clearTimeout(linger.current);
    linger.current = setTimeout(() => setOpen((now) => (now?.by === 'hover' ? null : now)), LINGER);
  };
  const blur = (e) => { if (open && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(null); };

  /** Left and right walk along the bar, down opens a menu, up and down walk through it. */
  const keys = (e) => {
    const box = e.target.closest('[data-menu]');
    const links = box ? [...box.querySelectorAll('ul a')] : [];
    const inside = links.indexOf(e.target);
    const tops = [...nav.current.querySelectorAll('[data-top]')];
    const go = (list, i) => {
      e.preventDefault();
      list[(i + list.length) % list.length].focus();
    };
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const from = tops.indexOf(inside < 0 ? e.target : box.querySelector('[data-top]'));
      go(tops, from + (e.key === 'ArrowRight' ? 1 : -1));
      setOpen(null);
    } else if (e.key === 'ArrowDown' && box && inside < 0) {
      e.preventDefault();
      setOpen({ name: box.dataset.menu, by: 'press' });
      requestAnimationFrame(() => box.querySelector('ul a').focus()); // once it shows
    } else if (inside >= 0 && e.key === 'ArrowDown') go(links, inside + 1);
    else if (inside >= 0 && e.key === 'ArrowUp') {
      if (inside) go(links, inside - 1);
      else go([box.querySelector('button')], 0);
    } else if (inside >= 0 && e.key === 'Home') go(links, 0);
    else if (inside >= 0 && e.key === 'End') go(links, links.length - 1);
  };

  return (
    <header className={s.header}>
      <div className={s.bar}>
        <a href="/" className={s.brand}><img src="/sleet-mark.webp" alt="" width="22" height="34" />Sleet</a>
        <nav ref={nav} className={s.nav} aria-label="Main" onKeyDown={keys}>
          {NAV.map((item) => {
            if (!item.links) return <NavLink key={item.name} link={item} path={path} className={s.item} data-top="" />;
            const shown = open?.name === item.name;
            const here = item.links.some((link) => current(link.href, path));
            return (
              <div key={item.name} className={s.menu} data-menu={item.name} onPointerEnter={enter(item.name)} onPointerLeave={leave} onBlur={blur}>
                <button
                  type="button" className={s.item} data-top="" data-here={here || undefined}
                  aria-expanded={shown} aria-controls={id + item.name} onClick={press(item.name)}
                >
                  {item.name}<svg viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" /></svg>
                </button>
                <ul id={id + item.name} className={s.drop} data-two={item.links[0].line ? '' : undefined} hidden={!shown}>
                  {item.links.map((link) => <li key={link.name}><NavLink link={link} path={path} onClick={() => setOpen(null)} /></li>)}
                </ul>
              </div>
            );
          })}
        </nav>
        <div className={s.side}>
          <GitHubLink className={s.git} />
          <SnowSwitch icon className={s.snow} />
          <Wallet className={s.wallet} />
          <a href="/app" className={s.app} aria-current={current('/app', path)}>Open app</a>
          <button ref={menu} type="button" className={s.toggle} aria-expanded={full} aria-controls={`${id}sheet`} onClick={() => setFull(!full)}>
            {full ? 'Close' : 'Menu'}
          </button>
        </div>
      </div>
      <nav ref={sheet} id={`${id}sheet`} className={s.sheet} data-open={full || undefined} aria-label="All pages" onClick={(e) => { if (e.target.closest('a')) setFull(false); }}>
        <ul className={s.pages}>
          {NAV.filter((item) => !item.links).map((item) => <li key={item.name}><NavLink link={item} path={path} /></li>)}
          <li><NavLink link={{ name: 'Open app', href: '/app' }} path={path} /></li>
        </ul>
        {NAV.filter((item) => item.links).map((item) => (
          <section key={item.name} aria-labelledby={`${id}all${item.name}`}>
            <h2 id={`${id}all${item.name}`}>{item.name}</h2>
            <ul>{item.links.map((link) => <li key={link.name}><NavLink link={link} path={path} /></li>)}</ul>
          </section>
        ))}
        <div className={s.sheetTools}><SnowSwitch /><GitHubLink /></div>
      </nav>
    </header>
  );
}
