'use client';
import { zeroAddress } from 'viem';
import { WEATHER_WORDS } from '../../lib/market/words';
import { PHASES } from '../../lib/market/clock';
import { localTime, money, percent } from '../../lib/vault/words';
import { Pager } from '../console/Deck';
import { txLink } from './Writer';
import { useBlockTimes } from './use-chain';
import s from './app.module.css';

function words({ name, args: a }, amount) {
  switch (name) {
    case 'Spent': return ['Agent paid', `${amount(a.amount, a.asset)} from ${a.agent} to ${a.to}, in ${WEATHER_WORDS[PHASES[a.phase]] ?? 'an unknown phase'}`];
    case 'PolicySet': return ['Limits set', `${a.agent}: ${amount(a.perSpend, a.asset)} at once, ${amount(a.perDay, a.asset)} a day, ${amount(a.lifetime, a.asset)} in total, ${percent(a.frostBps)} overnight, ${percent(a.deepBps)} at weekends, until ${localTime(a.expiry)}`];
    case 'RecipientSet': return [a.allowed ? 'Address added' : 'Address removed', `${a.agent} ${a.allowed ? 'may pay' : 'may no longer pay'} ${a.recipient}`];
    case 'Withdrawn': return ['Withdrawn', `${amount(a.amount, a.asset)} to ${a.to}`];
    case 'Deposited': return ['Deposited', `${amount(a.amount)} from ${a.from}`];
    case 'AgentRevoked': return ['Agent revoked', a.agent];
    case 'AgentFrozenSet': return [a.frozen ? 'Agent frozen' : 'Agent unfrozen', a.agent];
    case 'VaultFrozenSet': return [a.frozen ? 'Vault frozen' : 'Vault unfrozen', ''];
    default: return [name, ''];
  }
}

function Rows({ rows, amount }) {
  const times = useBlockTimes(rows.map((e) => e.block));
  return (
    <ol className={s.history}>
      {rows.map((e) => {
        const [what, more] = words(e, amount);
        return (
          <li key={`${e.tx}${e.index}`}>
            <b>{what}</b>
            <span>{more}</span>
            <a href={txLink(e.tx)} target="_blank" rel="noreferrer">{times[e.block] ? localTime(times[e.block]) : `Block ${e.block}`}</a>
          </li>
        );
      })}
    </ol>
  );
}

export default function History({ history, tokens }) {
  const amount = (value, asset = zeroAddress) => {
    const t = tokens[asset];
    if (!t || t.decimals === null) return `${value} of the smallest unit of ${asset}`;
    return asset === zeroAddress ? money(value, t) : `${money(value, t)} (${asset})`;
  };
  return (
    <div className={s.fit}>
      {history.step === 'reading' && <p>Reading the history from the chain.</p>}
      {history.step === 'failed' && <p>The history could not be read from the chain. This page tries again every 15 seconds.</p>}
      {history.step === 'done' && !history.events.length && <p>Nothing has happened in this vault yet.</p>}
      {history.step === 'done' && history.events.length > 0 && (
        <Pager list={[...history.events].reverse()} tall={96} name="History">
          {(rows) => <>{history.stale && <p>The newest part could not be read just now, so the latest events may be missing.</p>}<Rows rows={rows} amount={amount} /></>}
        </Pager>
      )}
    </div>
  );
}
