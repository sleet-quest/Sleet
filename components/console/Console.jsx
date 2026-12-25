'use client';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useAppKit } from '@reown/appkit/react';
import { getAddress, isAddress, zeroAddress } from 'viem';
import { FUNCTIONS, isFunction, missing, nextUp, onward, place, standing, urlFor } from '../../lib/console/functions';
import { contractsReady, factory, vault as at } from '../../lib/contracts';
import { FIELD_WORDS, listWords } from '../../lib/draft';
import { phaseAt, PHASES } from '../../lib/market/clock';
import { countdown, WEATHER_WORDS } from '../../lib/market/words';
import { useNow } from '../../lib/use-now';
import { limitLine, money, short } from '../../lib/vault/words';
import { chain } from '../../lib/wallet/config';
import Register from '../agents/Register';
import AddAgent from '../app/AddAgent';
import Agents from '../app/Agents';
import app from '../app/app.module.css';
import History from '../app/History';
import { Deposit, Withdraw } from '../app/Money';
import { ETH, isActive, useAgents, useReads, useStand, useTokens, useVault } from '../app/use-chain';
import { Act, TxStrip } from '../app/Writer';
import WrongWallet from '../app/WrongWallet';
import PaperAgents from '../paper/PaperAgents';
import { useSnow } from '../Snow';
import WalletButton from '../WalletButton';
import Cave from './Cave';
import Guard from './Guard';
import Vaults from './Vaults';
import s from './Console.module.css';

const KEY = 'sleet-vault:'; // the vault a wallet used last, in this browser
const on = (functionName, args) => ({ ...factory, functionName, args, chainId: chain.id });
const WORDS = { done: 'Done', next: 'Next', open: 'Ready' };
const SAY = { deposit: 'balance', agents: 'agents', freeze: 'state' };

/** Which vault the app works on: the one just picked, the one in the address, the one used last, or the newest. */
function useChoice(given, account, vaults) {
  const [picked, setPicked] = useState(null); // { by, vault }
  const [used, setUsed] = useState(null);
  useEffect(() => {
    if (!account) return;
    let value = null;
    try { value = localStorage.getItem(KEY + account); } catch {} // storage can be blocked
    setUsed(value && isAddress(value) ? getAddress(value) : null);
  }, [account]);
  const pick = useCallback((vault) => {
    setPicked({ by: account, vault });
    try { localStorage.setItem(KEY + account, vault); } catch {}
  }, [account]);
  const mine = picked?.by === account ? picked.vault : null;
  return [mine ?? given ?? (vaults.includes(used) ? used : vaults.at(-1)) ?? null, pick];
}

function Wallet({ account, wallet, v }) {
  const { open } = useAppKit();
  if (wallet === 'looking') return <p>Looking for your wallet.</p>;
  if (wallet !== 'ok') {
    return (
      <div className={app.gate}>
        <p>{wallet === 'wrong' ? 'Your wallet is on another network. Sleet runs on Robinhood Chain only.' : 'A vault holds your money and lets AI agents spend only what you allow. Your wallet owns it.'}</p>
        <WalletButton className={app.solid} />
      </div>
    );
  }
  return (
    <div className={app.edit}>
      <dl className={app.facts2}>
        <div><dt>Connected</dt><dd>{account}</dd></div>
        <div><dt>Network</dt><dd>{chain.name}</dd></div>
      </dl>
      {v.step === 'done' && v.owner !== account
        ? <WrongWallet owner={v.owner} account={account} />
        : <div className={app.buttons}><button type="button" className={app.outline} onClick={() => open({ view: 'Account' })}>Open the account window</button></div>}
    </div>
  );
}

function Freeze({ v, contract, stop, agents }) {
  const now = useNow();
  const policies = agents.flatMap((a) => (a.frozen ? [] : a.limits)).map((l) => l.policy).filter((p) => v.time < p.expiry);
  const here = now === null ? null : phaseAt(now);
  const bell = here?.phase === v.phase ? here.nextBell : null; // the two can differ for a moment at a bell
  return (
    <div className={app.edit}>
      <p className={s.big}>The vault is {v.frozen ? 'frozen' : 'open'}.</p>
      <p>{v.frozen ? 'No agent can spend. You can still withdraw.' : bell === null ? 'Agents can spend within their limits.' : limitLine(policies, v.phase, bell, now)}</p>
      <Act
        label={v.frozen ? 'Unfreeze the vault' : 'Freeze the vault'} quiet={v.frozen} stop={stop}
        say={v.frozen ? 'Unfreeze this vault, so its agents can spend within their limits again.' : 'Freeze this vault, so no agent can spend. You can still withdraw.'}
        make={() => ({ call: { ...contract, functionName: 'setFrozen', args: [!v.frozen] } })}
      />
    </div>
  );
}

/** The line over everything: which vault, what it holds and what the clock says. */
function Status({ v, vault }) {
  const now = useNow();
  const here = now === null ? null : phaseAt(now);
  if (v.step !== 'done') return <p className={s.status}>{v.step === 'failed' ? 'The vault could not be read from the chain. This page tries again every 15 seconds.' : 'Reading the vault from the chain.'}</p>;
  return (
    <>
      <dl className={s.status}>
        <div><dt>Vault</dt><dd title={vault}>{short(vault)}</dd></div>
        <div><dt>Balance</dt><dd>{money(v.balance, ETH)}</dd></div>
        <div><dt>State</dt><dd>{v.frozen ? 'frozen' : 'open'}</dd></div>
        <div data-wide=""><dt>Phase</dt><dd>{WEATHER_WORDS[PHASES[v.phase]]}</dd></div>
        <div data-wide=""><dt>Next bell in</dt><dd><span role="timer" aria-live="off">{here?.nextBell && here.phase === v.phase ? countdown(here.nextBell - now) : '--:--:--'}</span></dd></div>
      </dl>
      {v.stale && <p className={s.stale} role="status">The chain is not answering just now. These numbers may be old.</p>}
    </>
  );
}

/** One open function. It grows out of the tile that was tapped. */
function Panel({ id, from, facts, go, close, children }) {
  const box = useRef(null);
  const title = useRef(null);
  const at0 = useRef(from);
  const next = onward(id, facts);
  const done = standing(id, facts) === 'done';

  useLayoutEffect(() => {
    title.current.focus({ preventScroll: true });
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const el = box.current;
    const { left, top, width, height } = el.getBoundingClientRect();
    const tile = at0.current;
    const start = tile
      ? `translate(${tile.left - left}px, ${tile.top - top}px) scale(${tile.width / width}, ${tile.height / height})`
      : 'translate(4%, 4%) scale(0.92)';
    el.animate([{ transform: start, opacity: tile ? 0.5 : 0 }, { transform: 'none', opacity: 1 }], { duration: tile ? 460 : 320, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
    for (const [i, part] of [...el.children].entries()) {
      part.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 0, transform: 'translateY(14px)', offset: 0.3 }, { opacity: 1, transform: 'none' }], { duration: 420 + i * 70, easing: 'ease-out' });
    }
  }, []);

  return (
    <section ref={box} className={s.panel} aria-labelledby="function-title">
      <header className={s.head}>
        <button type="button" className={s.back} onClick={close} aria-label="All functions"><svg viewBox="0 0 16 12" aria-hidden="true"><path d="M6 1L1 6l5 5M1 6h14" /></svg>All functions</button>
        <h1 id="function-title" ref={title} tabIndex={-1}><small>{place(id) + 1}</small>{FUNCTIONS[place(id)].name}</h1>
      </header>
      <div className={`${s.work} ${app.compact}`}><Guard>{children}</Guard></div>
      {next && (
        <footer className={s.onward}>
          {done && <p>This step is done.</p>}
          <button type="button" className={done ? app.solid : app.outline} aria-label={`Next: ${FUNCTIONS[place(next)].name}`} onClick={() => go(next)}>Next<span>: {FUNCTIONS[place(next)].name}</span></button>
        </footer>
      )}
    </section>
  );
}

/** What stands in a function that needs another one first. */
const First = ({ need, facts, go }) => (
  <div className={app.gate}>
    <p>{need === 'vault' ? 'This works on a vault, and you have none open yet.' : facts.wallet === 'looking' ? 'Looking for your wallet.' : 'This needs your wallet first.'}</p>
    {facts.wallet !== 'looking' && <button type="button" className={app.solid} onClick={() => go(need)}>Go to step {place(need) + 1}: {FUNCTIONS[place(need)].name}</button>}
  </div>
);

/**
 * The app on one screen that never scrolls. All functions stand in the order they are used; a tap opens one, and only that one works.
 * The open function is in the address (?do=deposit), so the browser's back button closes it and a link can point at it.
 * `given` is the vault of /app/vault/[address]; `odd` says that the address there is not one.
 */
export default function Console({ given = null, odd = false, draft, dropped }) {
  const asked = useSearchParams().get('do');
  const id = isFunction(asked) ? asked : null;
  const root = useRef(null);
  const from = useRef(null); // the box of the tapped tile
  const was = useRef(null); // the function that was open, so the focus goes back to its tile
  const pushed = useRef(false); // this page added the open function to the history itself
  const snow = useSnow();

  const { address: account, reason } = useStand();
  const wallet = !reason ? 'ok' : reason.startsWith('Looking') ? 'looking' : reason.startsWith('Switch') ? 'wrong' : 'none';
  const own = useReads(contractsReady && account ? [on('vaultsOf', [account])] : []);
  const list = { step: own.step, vaults: own.values[0] ?? [] };
  const known = useReads(contractsReady && given ? [on('isVault', [given])] : []);
  const real = given && known.values[0] ? given : null;
  const [vault, pick] = useChoice(real, account, list.vaults);

  const target = vault ?? zeroAddress;
  const v = useVault(target, Boolean(vault));
  const { step, agents, tokens: listed, history } = useAgents(target, Boolean(vault));
  const tokens = useTokens(listed, target);
  const { reason: standing0 } = useStand(v.owner);

  const active = v.step === 'done' ? agents.filter((a) => isActive(a, v.time)).length : 0;
  const limited = agents.some((a) => a.limits.length > 0); // a frozen agent is still an agent
  const facts = { wallet, vault: Boolean(vault), funded: v.step === 'done' && v.balance > 0n, agent: limited };
  const next = nextUp(facts);
  const reading = wallet === 'looking' || own.step === 'reading' || (given && known.step === 'reading') || (vault && (v.step === 'reading' || step === 'reading'));

  const go = useCallback((name, tile) => {
    from.current = tile ? tile.getBoundingClientRect() : null;
    const url = urlFor(window.location.href, name);
    if (id) window.history.replaceState(null, '', url);
    else { window.history.pushState(null, '', url); pushed.current = true; }
    if (from.current) snow.current?.burst(from.current.left + from.current.width / 2, from.current.top + from.current.height / 2, 40);
  }, [id, snow]);
  const close = useCallback(() => {
    if (pushed.current) { pushed.current = false; window.history.back(); } else window.history.replaceState(null, '', urlFor(window.location.href, null));
  }, []);

  useEffect(() => {
    if (id) {
      was.current = id;
      const onKey = (e) => {
        if (e.key === 'Escape' && !e.defaultPrevented && root.current.contains(e.target)) close();
      };
      document.addEventListener('keydown', onKey);
      return () => document.removeEventListener('keydown', onKey);
    }
    pushed.current = false;
    if (was.current) root.current.querySelector(`[data-tile="${was.current}"]`)?.focus({ preventScroll: true });
    was.current = null;
    const settle = setTimeout(() => snow.current?.refresh(), 60); // the tiles hold snow
    return () => clearTimeout(settle);
  }, [id, close, snow]);

  const shared = { v, contract: at(target), stop: standing0, account, agents, tokens, step, history, go };
  const first = id && missing(id, facts);
  const body = () => {
    if (id === 'wallet') return <Wallet account={account} wallet={wallet} v={v} />;
    if (first) return <First need={first} facts={facts} go={go} />;
    if (id === 'vault') return <Vaults list={list} vault={vault} account={account} stop={reason} onPick={pick} />;
    if (id === 'register') return <Register deck />;
    if (id === 'paper') return <PaperAgents deck />;
    if (v.step !== 'done') return <p role="status">{v.step === 'failed' ? 'The vault could not be read from the chain. This page tries again every 15 seconds.' : 'Reading the vault from the chain.'}</p>;
    if (id === 'deposit') return <Deposit {...shared} />;
    if (id === 'agent') return <AddAgent {...shared} draft={draft} dropped={dropped} />;
    if (id === 'agents') return <Agents {...shared} />;
    if (id === 'freeze') return <Freeze {...shared} />;
    if (id === 'withdraw') return <Withdraw {...shared} />;
    return <History history={history} tokens={tokens} />;
  };

  if (!contractsReady) return <main className={s.root}><p className={s.only}>Contracts are not deployed yet.</p></main>;

  const live = { balance: v.step === 'done' && money(v.balance, ETH), agents: v.step === 'done' && step === 'done' && `${active} active`, state: v.step === 'done' && (v.frozen ? 'Frozen now' : 'Open now') };
  const label = (f) => {
    const how = standing(f.id, facts);
    if (how === 'wait') return `After step ${place(missing(f.id, facts)) + 1}`;
    return (vault && live[SAY[f.id]]) || WORDS[how];
  };
  return (
    <main ref={root} className={s.root} data-open={id || undefined}>
      <Cave depth={id ? place(id) + 1 : 0} />
      <div className={s.stage}>
        <div className={s.bar}>
          {vault ? <Status v={v} vault={vault} /> : <p className={s.status}>{reading ? 'Looking at the chain.' : 'No vault open yet.'}</p>}
          {(odd || (given && known.step === 'done' && !real)) && <p className={s.stale}>The address in this link is not a Sleet vault.</p>}
        </div>
        {!id && (
          <div className={s.hub}>
            <div className={s.title}>
              <h1>{reading ? 'One moment' : next ? `Next: ${FUNCTIONS[place(next)].name}` : 'Your vault is set up'}</h1>
              <p>
                {draft ? `You brought a limit from the landing page. It is filled in at step 4.${dropped.length ? ` We could not read the ${listWords(dropped.map((f) => FIELD_WORDS[f]), 'and')} in the link.` : ''}`
                  : 'Tap one. It opens alone, and the others wait here.'}
              </p>
            </div>
            <ol className={s.tiles}>
              {FUNCTIONS.map((f, i) => (
                <li key={f.id}>
                  <button type="button" data-tile={f.id} data-how={reading && f.need ? undefined : standing(f.id, facts)} data-snow="7" onClick={(e) => go(f.id, e.currentTarget)}>
                    <i>{i + 1}</i><b>{f.name}</b><span>{f.line}</span><em>{reading ? ' ' : label(f)}</em>
                  </button>
                </li>
              ))}
            </ol>
          </div>
        )}
        {id && (
          <div className={s.open}>
            <nav className={s.rail} aria-label="All functions">
              <ol>
                {FUNCTIONS.map((f, i) => (
                  <li key={f.id}>
                    <button type="button" data-how={standing(f.id, facts)} aria-current={f.id === id ? 'step' : undefined} aria-label={`${i + 1}. ${f.name}`} onClick={() => f.id !== id && go(f.id)}>
                      <i>{i + 1}</i><b>{f.name}</b>
                    </button>
                  </li>
                ))}
              </ol>
            </nav>
            <Panel key={id} id={id} from={from.current} facts={facts} go={go} close={close}>{body()}</Panel>
          </div>
        )}
        <div className={s.tx}><TxStrip /></div>
        <noscript><p>This page reads the chain in your browser, so it needs JavaScript.</p></noscript>
      </div>
    </main>
  );
}
