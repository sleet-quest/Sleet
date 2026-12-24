'use client';
import { contractsReady, factory, vault as at } from '../../lib/contracts';
import { phaseAt, PHASES } from '../../lib/market/clock';
import { countdown, WEATHER_WORDS } from '../../lib/market/words';
import { useNow } from '../../lib/use-now';
import { limitLine, money, short } from '../../lib/vault/words';
import { chain } from '../../lib/wallet/config';
import AddAgent from './AddAgent';
import Agents from './Agents';
import History from './History';
import WrongWallet from './WrongWallet';
import { Deposit, Withdraw } from './Money';
import { Act, TxStrip } from './Writer';
import { ETH, useAgents, useReads, useStand, useTokens, useVault } from './use-chain';
import s from './app.module.css';

const Only = ({ children }) => <main className={s.main}><section className={s.section}><p className={s.only}>{children}</p></section></main>;

export default function VaultPage({ address, draft, dropped }) {
  const real = Boolean(contractsReady && address);
  const { step, values: [known] } = useReads(real ? [{ ...factory, functionName: 'isVault', args: [address], chainId: chain.id }] : []);
  if (!contractsReady) return <Only>Contracts are not deployed yet.</Only>;
  if (!address) return <Only>This address is not a Sleet vault.</Only>;
  if (step === 'reading') return <Only>Asking the factory whether this is a Sleet vault.<noscript> This page reads the chain in your browser, so it needs JavaScript.</noscript></Only>;
  if (step === 'failed') return <Only>The factory did not answer, so we cannot tell whether this is a Sleet vault. This page tries again every 15 seconds.</Only>;
  if (!known) return <Only>This address is not a Sleet vault.</Only>;
  return <Vault key={address} address={address} draft={draft} dropped={dropped} />;
}

/** The phase, and the time to the next bell from our copy of the calendar. */
function Bell({ v, policies }) {
  const now = useNow();
  if (now === null) return null;
  const here = phaseAt(now);
  const bell = here.phase === v.phase ? here.nextBell : null; // the two can differ for a moment at a bell
  return (
    <>
      <p className={s.line}>{bell === null ? 'The bell is ringing. The limits change with the next block.' : limitLine(policies, v.phase, bell, now)}</p>
      <dl className={s.quick}>
        <div><dt>Phase</dt><dd>{WEATHER_WORDS[PHASES[v.phase]]}</dd></div>
        <div><dt>Next bell in</dt><dd><span role="timer" aria-live="off">{bell ? countdown(bell - now) : '--:--:--'}</span></dd></div>
        <div><dt>Vault</dt><dd>{v.frozen ? 'frozen' : 'open'}</dd></div>
      </dl>
    </>
  );
}

function Vault({ address, draft, dropped }) {
  const v = useVault(address);
  const { step, agents, tokens: listed, history } = useAgents(address);
  const tokens = useTokens(listed, address);
  const { reason: standing, address: account } = useStand(v.owner);
  if (v.step !== 'done') {
    return <Only>{v.step === 'reading' ? 'Reading the vault from the chain.' : 'The vault could not be read from the chain. This page tries again every 15 seconds.'}</Only>;
  }
  const c = at(address);
  const freeze = v.frozen ? 'Unfreeze the vault' : 'Freeze the vault';
  const policies = agents.flatMap((a) => (a.frozen ? [] : a.limits)).map((l) => l.policy).filter((p) => v.time < p.expiry);
  const shared = { v, contract: c, stop: standing, account, agents, tokens };
  return (
    <main className={s.main}>
      <div className={s.top}>
        <div className={s.keep}>
          <p>Vault <span title={address}>{short(address)}</span> <b>{v.frozen ? 'frozen' : 'open'}</b></p>
          <Act
            label={freeze} quiet={v.frozen} stop={standing}
            say={v.frozen ? 'Unfreeze this vault, so its agents can spend within their limits again.' : 'Freeze this vault, so no agent can spend. You can still withdraw.'}
            make={() => ({ call: { ...c, functionName: 'setFrozen', args: [!v.frozen] } })}
          />
        </div>
        <TxStrip />
      </div>

      <section className={s.section}>
        <h1 className={s.balance}><small>Balance</small> {money(v.balance, ETH)}</h1>
        {v.stale && <p className={s.notice} role="status">The chain is not answering just now. These are the last numbers we read, and they may be old.</p>}
        <Bell v={v} policies={policies} />
        <p className={s.full}>Vault address: {address}. Owner: {v.owner}{account === v.owner ? ' (you)' : ''}.</p>
        {account && account !== v.owner && <WrongWallet owner={v.owner} account={account} />}
        <div className={s.money}>
          <Deposit {...shared} />
          <Withdraw {...shared} />
        </div>
      </section>

      <Agents {...shared} step={step} />
      <AddAgent {...shared} draft={draft} dropped={dropped} />
      <History history={history} tokens={tokens} />
    </main>
  );
}
