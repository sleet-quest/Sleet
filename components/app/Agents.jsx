'use client';
import { useState } from 'react';
import { formatUnits } from 'viem';
import { draftProblems } from '../../lib/draft';
import { policyArgs, readAddresses, toLimits } from '../../lib/vault/forms';
import { localTime, money, percent, policySentence, recipientsSentence, short } from '../../lib/vault/words';
import { scaled, spentToday } from '../../lib/vault-rules';
import Deck, { Pager } from '../console/Deck';
import LimitFields, { TextField } from './LimitFields';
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
    <Deck cards={[
      { id: 'limit', title: 'The new limits', problem: wrong ?? null, body: (
        <>
          <LimitFields draft={draft} onChange={setDraft} problems={problems} symbol={asset.symbol} />
          <p className={s.hint}>What the agent has already spent keeps counting against them.</p>
        </>
      ) },
      { id: 'sign', title: 'Check it and sign', body: (
        <Act
          label="Change the limits" stop={stop ?? wrong}
          say={limits && policySentence({ agent: agent.agent, limits, asset, end: localTime(expiry) })}
          make={() => ({ call: { ...contract, functionName: 'setPolicy', args: policyArgs(agent.agent, limit.asset, limits, expiry) } })}
          onEnd={(end) => end === 'confirmed' && done()}
        />
      ) },
    ]}
    />
  );
}

function Addresses({ agent, v, contract, stop }) {
  const [text, setText] = useState('');
  const [adding, setAdding] = useState(agent.recipients.length === 0);
  const { list: more, problem } = readAddresses(text, { [v.address]: 'The vault cannot pay itself.' });
  const set = (addresses, allowed) => () => ({ call: { ...contract, functionName: 'setRecipients', args: [agent.agent, addresses, allowed] } });
  return (
    <div className={s.fill}>
      <div className={s.actions}>
        <button type="button" className={s.plain} aria-pressed={!adding} onClick={() => setAdding(false)}>Allowed now: {agent.recipients.length}</button>
        <button type="button" className={s.plain} aria-pressed={adding} onClick={() => setAdding(true)}>Add addresses</button>
      </div>
      {adding ? (
        <div className={s.edit}>
          <TextField label="Addresses to add, one on each line" rows={3} maxLength={4000} value={text} onChange={setText} problem={text ? problem : null} />
          <Act
            label="Add the addresses" stop={stop ?? problem} say={!problem && recipientsSentence(agent.agent, more, true)}
            make={set(more, true)} onEnd={(end) => { if (end === 'confirmed') { setText(''); setAdding(false); } }}
          />
        </div>
      ) : (
        <div className={s.fit}>
          {agent.recipients.length === 0 ? <p>This agent cannot pay anyone until you add an address.</p> : (
            <Pager list={agent.recipients} tall={150} name="Allowed addresses">
              {(rows) => (
                <ul className={s.addresses}>
                  {rows.map((to) => <li key={to}><Act label={`Remove ${to}`} quiet stop={stop} say={recipientsSentence(agent.agent, [to], false)} make={set([to], false)} /></li>)}
                </ul>
              )}
            </Pager>
          )}
        </div>
      )}
    </div>
  );
}

/** One agent: first how it stands, then one thing at a time that can be done with it. */
function Agent({ agent, v, contract, stop, tokens }) {
  const [open, setOpen] = useState(null); // 'freeze', 'revoke', 'addresses', or the asset whose limits change
  const [which, setWhich] = useState(0); // the asset on show, for an agent with several
  const freeze = agent.frozen ? 'Unfreeze' : 'Freeze';
  const limit = agent.limits[Math.min(which, agent.limits.length - 1)];
  const asset = tokens[limit.asset];
  const back = () => setOpen(null);
  if (!open) {
    return (
      <div className={s.agent}>
        <h3>{agent.agent}</h3>
        {agent.frozen && <p className={s.notice}>Frozen by you. It cannot spend.</p>}
        {agent.limits.length > 1 && (
          <div className={s.actions}>
            {agent.limits.map((l, i) => <button key={l.asset} type="button" className={s.plain} aria-pressed={l === limit} onClick={() => setWhich(i)}>{tokens[l.asset]?.symbol ?? short(l.asset)}</button>)}
          </div>
        )}
        <Limit limit={limit} asset={asset} v={v} />
        {!agent.recipients.length && <p className={s.notice}>The limit is set, but the agent cannot pay anyone until you add an address.</p>}
        <div className={s.pick}>
          {asset?.decimals != null && <button type="button" className={s.outline} onClick={() => setOpen(limit.asset)}>Change limits</button>}
          <button type="button" className={s.outline} onClick={() => setOpen('addresses')}>Addresses: {agent.recipients.length}</button>
          <button type="button" className={s.outline} onClick={() => setOpen('freeze')}>{freeze}</button>
          <button type="button" className={s.outline} onClick={() => setOpen('revoke')}>Revoke</button>
        </div>
      </div>
    );
  }
  return (
    <div className={s.fill}>
      <p className={s.crumb}><button type="button" className={s.plain} onClick={back}>Back to {short(agent.agent)}</button></p>
      {open === limit.asset && <Change agent={agent} limit={limit} asset={asset} v={v} contract={contract} stop={stop} done={back} />}
      {open === 'addresses' && <Addresses agent={agent} v={v} contract={contract} stop={stop} />}
      {open === 'freeze' && (
        <Act
          label={`${freeze} this agent`} stop={stop}
          say={agent.frozen ? `Let ${agent.agent} spend within its limits again.` : `Stop ${agent.agent} from spending until you unfreeze it. Its limits and addresses stay.`}
          make={() => ({ call: { ...contract, functionName: 'setAgentFrozen', args: [agent.agent, !agent.frozen] } })}
          onEnd={(end) => end === 'confirmed' && back()}
        />
      )}
      {open === 'revoke' && (
        <Act
          label="Revoke this agent" stop={stop}
          say={`Take away every limit and every address ${agent.agent} has in this vault. To bring it back you would add it again.`}
          make={() => ({ call: { ...contract, functionName: 'revokeAgent', args: [agent.agent] } })}
        />
      )}
    </div>
  );
}

export default function Agents({ step, agents, go, ...rest }) {
  const live = agents.filter((a) => a.limits.length > 0);
  const gone = agents.filter((a) => a.limits.length === 0 && a.revoked).length;
  if (step === 'reading') return <p>Reading the vault’s history to find its agents.</p>;
  if (step === 'failed') return <p>The agents could not be read from the chain. This page tries again every 15 seconds.</p>;
  if (!live.length) {
    return (
      <div className={s.gate}>
        <p>No agent has a limit in this vault.{gone > 0 && ` You have revoked ${gone}.`}</p>
        <button type="button" className={s.solid} onClick={() => go('agent')}>Add an agent</button>
      </div>
    );
  }
  return <Pager list={live} size={1} name="Your agents">{([agent]) => <Agent key={agent.agent} agent={agent} {...rest} />}</Pager>;
}
