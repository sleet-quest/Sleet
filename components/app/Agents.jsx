'use client';
import { useState } from 'react';
import { formatUnits } from 'viem';
import { draftProblems } from '../../lib/draft';
import { policyArgs, readAddresses, toLimits } from '../../lib/vault/forms';
import { localTime, money, percent, policySentence, recipientsSentence } from '../../lib/vault/words';
import { scaled, spentToday } from '../../lib/vault-rules';
import LimitFields, { TextField } from './LimitFields';
import Overhang from '../scenes/Overhang';
import { Act } from './Writer';
import { ETH } from './use-chain';
import s from './app.module.css';

const DAY = 86_400;
const MAX_DAYS = 365;

/** The day's limit as a bar: what the clock leaves of it, and what is already spent. */
function Gauge({ perDay, today, spent }) {
  const part = (n) => Math.min(1, Number((n * 10_000n) / perDay) / 10_000);
  return (
    <div className={s.gauge} aria-hidden="true">
      <i className={s.kept} style={{ transform: `scaleX(${part(today)})` }} />
      <i className={s.spent} style={{ transform: `scaleX(${part(spent)})` }} />
    </div>
  );
}

function Limit({ limit: { policy: p, available }, asset, v }) {
  const today = scaled(p.perDay, p, v.phase);
  const spent = spentToday(p, v.time);
  const left = p.lifetime > p.spentTotal ? p.lifetime - p.spentTotal : 0n;
  const over = v.time >= p.expiry;
  if (asset?.decimals === null || !asset) return <p>This limit is for a token that could not be read, so its amounts cannot be shown.</p>;
  return (
    <>
      <p className={s.can}><small>Can spend now, at once</small> {money(available, asset)}</p>
      <Gauge perDay={p.perDay} today={today} spent={spent} />
      <dl className={s.facts2}>
        <div><dt>Spent today</dt><dd>{money(spent, asset)} of {money(today, asset)}</dd></div>
        {today !== p.perDay && <div><dt>Full daily limit</dt><dd>{money(p.perDay, asset)}</dd></div>}
        <div><dt>Most per spend now</dt><dd>{money(scaled(p.perSpend, p, v.phase), asset)}</dd></div>
        <div><dt>Total left</dt><dd>{money(left, asset)} of {money(p.lifetime, asset)}</dd></div>
        <div><dt>Kept overnight, at weekends</dt><dd>{percent(p.frostBps)}, {percent(p.deepBps)}</dd></div>
        <div><dt>{over ? 'Ended' : 'Ends'}</dt><dd>{localTime(p.expiry)}</dd></div>
      </dl>
    </>
  );
}

const startFrom = (p, asset, time) => {
  const whole = (bps) => (bps % 100 === 0 ? String(bps / 100) : '');
  return {
    perSpend: formatUnits(p.perSpend, asset.decimals), perDay: formatUnits(p.perDay, asset.decimals), lifetime: formatUnits(p.lifetime, asset.decimals),
    frostPercent: whole(p.frostBps), deepPercent: whole(p.deepBps),
    days: String(Math.min(MAX_DAYS, Math.max(1, Math.ceil((p.expiry - time) / DAY)))),
  };
};

function Change({ agent, limit, asset, v, contract, stop, done }) {
  const [draft, setDraft] = useState(() => startFrom(limit.policy, asset, v.time));
  const problems = draftProblems(draft, asset.decimals);
  const wrong = problems[0]?.[1];
  const limits = wrong ? null : toLimits(draft, asset.decimals);
  const expiry = wrong ? 0 : v.time + Number(draft.days) * DAY;
  return (
    <div className={s.edit}>
      <LimitFields draft={draft} onChange={setDraft} problems={problems} symbol={asset.symbol} />
      <p className={s.hint}>What the agent has already spent keeps counting against the new limits.</p>
      <Act
        label="Change the limits" stop={stop ?? wrong}
        say={limits && policySentence({ agent: agent.agent, limits, asset, end: localTime(expiry) })}
        make={() => ({ call: { ...contract, functionName: 'setPolicy', args: policyArgs(agent.agent, limit.asset, limits, expiry) } })}
        onEnd={(end) => end === 'confirmed' && done()}
      />
    </div>
  );
}

function Addresses({ agent, v, contract, stop }) {
  const [text, setText] = useState('');
  const { list, problem } = readAddresses(text, { [v.address]: 'The vault cannot pay itself.' });
  const set = (addresses, allowed) => () => ({ call: { ...contract, functionName: 'setRecipients', args: [agent.agent, addresses, allowed] } });
  return (
    <div className={s.edit}>
      {agent.recipients.length === 0 && <p>This agent cannot pay anyone until you add an address.</p>}
      <ul className={s.addresses}>
        {agent.recipients.map((to) => (
          <li key={to}><Act label={`Remove ${to}`} quiet stop={stop} say={recipientsSentence(agent.agent, [to], false)} make={set([to], false)} /></li>
        ))}
      </ul>
      <TextField label="Addresses to add, one on each line" rows={3} maxLength={4000} value={text} onChange={setText} problem={text ? problem : null} />
      <Act
        label="Add the addresses" stop={stop ?? problem} say={!problem && recipientsSentence(agent.agent, list, true)}
        make={set(list, true)} onEnd={(end) => end === 'confirmed' && setText('')}
      />
    </div>
  );
}

function Agent({ agent, v, contract, stop, tokens }) {
  const [open, setOpen] = useState(null); // 'freeze', 'revoke', 'addresses', or the asset whose limits change
  const toggle = (name) => setOpen(open === name ? null : name);
  const tab = (name, label) => <button key={name} type="button" className={s.plain} aria-expanded={open === name} onClick={() => toggle(name)}>{label}</button>;
  const freeze = agent.frozen ? 'Unfreeze' : 'Freeze';
  const readable = agent.limits.filter((l) => tokens[l.asset]?.decimals != null);
  const editing = readable.find((l) => l.asset === open);
  return (
    <li className={s.agent}>
      <h3>{agent.agent}</h3>
      {agent.frozen && <p className={s.notice}>You have frozen this agent. It cannot spend.</p>}
      {agent.limits.map((limit) => (
        <div key={limit.asset} className={s.limit}>
          {limit.asset !== ETH.asset && <p className={s.hint}>Token {limit.asset}</p>}
          <Limit limit={limit} asset={tokens[limit.asset]} v={v} />
        </div>
      ))}
      <p className={agent.recipients.length ? undefined : s.notice}>
        {agent.recipients.length ? `May pay ${agent.recipients.length === 1 ? '1 address' : `${agent.recipients.length} addresses`}.` : 'The limit is set, but the agent cannot pay anyone until you add an address.'}
      </p>
      <div className={s.actions}>
        {readable.map((l) => tab(l.asset, l.asset === ETH.asset ? 'Change limits' : `Change ${tokens[l.asset].symbol} limits`))}
        {tab('addresses', 'Edit addresses')}
        {tab('freeze', freeze)}
        {tab('revoke', 'Revoke')}
      </div>
      {editing && <Change key={editing.asset} agent={agent} limit={editing} asset={tokens[editing.asset]} v={v} contract={contract} stop={stop} done={() => setOpen(null)} />}
      {open === 'addresses' && <Addresses agent={agent} v={v} contract={contract} stop={stop} />}
      {open === 'freeze' && (
        <Act
          label={`${freeze} this agent`} stop={stop}
          say={agent.frozen ? `Let ${agent.agent} spend within its limits again.` : `Stop ${agent.agent} from spending until you unfreeze it. Its limits and addresses stay.`}
          make={() => ({ call: { ...contract, functionName: 'setAgentFrozen', args: [agent.agent, !agent.frozen] } })}
          onEnd={(end) => end === 'confirmed' && setOpen(null)}
        />
      )}
      {open === 'revoke' && (
        <Act
          label="Revoke this agent" stop={stop}
          say={`Take away every limit and every address ${agent.agent} has in this vault. To bring it back you would add it again.`}
          make={() => ({ call: { ...contract, functionName: 'revokeAgent', args: [agent.agent] } })}
        />
      )}
    </li>
  );
}

export default function Agents({ step, agents, ...rest }) {
  const live = agents.filter((a) => a.limits.length > 0);
  const gone = agents.filter((a) => a.limits.length === 0 && a.revoked);
  return (
    <section className={s.section} data-ground="snowfield">
      <h2>Agents</h2>
      {step === 'reading' && <p>Reading the vault’s history to find its agents.</p>}
      {step === 'failed' && <p>The agents could not be read from the chain. This page tries again every 15 seconds.</p>}
      {step === 'done' && !live.length && <p>No agent has a limit in this vault. Add one below.</p>}
      <ul className={s.agents}>{live.map((agent) => <Agent key={agent.agent} agent={agent} {...rest} />)}</ul>
      {gone.length > 0 && <p className={s.hint}>Revoked: {gone.map((a) => a.agent).join(', ')}.</p>}
      <Overhang />
    </section>
  );
}
