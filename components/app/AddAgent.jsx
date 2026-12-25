'use client';
import { useEffect, useId, useState } from 'react';
import { zeroAddress } from 'viem';
import { usePublicClient } from 'wagmi';
import { draftProblems, FIELD_WORDS, listWords } from '../../lib/draft';
import {
  addressProblem, EMPTY, packPlan, policyArgs, readAddress, readAddresses, samePolicy, toLimits, unpackPlan,
} from '../../lib/vault/forms';
import { localTime, policySentence, recipientsSentence } from '../../lib/vault/words';
import { chain } from '../../lib/wallet/config';
import Deck from '../console/Deck';
import LimitFields, { TextField } from './LimitFields';
import { txLink, useWriter } from './Writer';
import { ETH, useReads, useTokens } from './use-chain';
import s from './app.module.css';

const DAY = 86_400;
const NO_ADDRESS = 'The limit is set, but the agent cannot pay anyone until you add an address.';

/** The plan lives in this browser, so a reload between the two transactions loses nothing. */
function usePlan(vault) {
  const key = `sleet-plan:${vault}`;
  const [plan, setPlan] = useState(null);
  useEffect(() => {
    try {
      setPlan(unpackPlan(localStorage.getItem(key)));
    } catch {
      // storage is blocked: the plan then only lasts until a reload
    }
  }, [key]);
  const save = (next) => {
    setPlan(next);
    try {
      if (next) localStorage.setItem(key, packPlan(next));
      else localStorage.removeItem(key);
    } catch {
      // as above
    }
  };
  return [plan, save];
}

export default function AddAgent(props) {
  const [plan, save] = usePlan(props.v.address);
  return plan ? <Steps {...props} plan={plan} save={save} /> : <Form {...props} save={save} />;
}

function Form({ v, stop, agents, draft: brought, dropped, save }) {
  const id = useId();
  const [agent, setAgent] = useState('');
  const [kind, setKind] = useState('eth');
  const [token, setToken] = useState('');
  const [draft, setDraft] = useState(brought ?? EMPTY);
  const [pay, setPay] = useState('');

  const typed = kind === 'token' ? readAddress(token) : null;
  const read = useTokens(typed && typed !== zeroAddress ? [typed] : [], v.address);
  const asset = kind === 'eth' ? ETH : read[typed];
  const tokenWrong = kind === 'eth' ? null
    : addressProblem(token) ?? (!asset ? 'Reading this token.' : asset.decimals === null ? 'This address does not answer like a token.' : null);
  const agentWrong = addressProblem(agent, { [v.address]: 'The vault cannot be its own agent.', [v.owner]: 'The owner cannot be an agent. Give the agent its own wallet.' });
  const problems = draftProblems(draft, asset?.decimals ?? 18);
  const { list, problem: payWrong } = readAddresses(pay, { [v.address]: 'The vault cannot pay itself.' });
  const known = agents.find((a) => a.agent === readAddress(agent));
  const wrong = stop ?? agentWrong ?? tokenWrong ?? problems[0]?.[1] ?? payWrong ?? null;

  const begin = () => save({
    agent: readAddress(agent), asset: asset.asset, symbol: asset.symbol, decimals: asset.decimals,
    limits: toLimits(draft, asset.decimals), days: Number(draft.days), expiry: null, recipients: list, step: 1, hash: null,
  });

  return (
    <Deck cards={[
      { id: 'who', title: 'Which wallet does the agent use?', problem: agentWrong, body: (
        <>
          <TextField label="Agent wallet" maxLength={60} value={agent} onChange={setAgent} problem={agent ? agentWrong : null} hint="The address the agent signs with. It needs a little ETH of its own for network fees." />
          {known?.limits.length > 0 && <p className={s.notice}>This agent already has a limit here. The new one replaces it for the same asset.</p>}
          {known?.frozen && <p className={s.notice}>This agent is frozen in this vault. It stays frozen until you unfreeze it.</p>}
        </>
      ) },
      { id: 'what', title: 'What may it spend?', problem: tokenWrong, body: (
        <>
          <fieldset className={s.choice}>
            <legend>It may spend</legend>
            {[['eth', 'ETH'], ['token', 'Another token']].map(([value, label]) => (
              <label key={value}><input type="radio" name={`${id}kind`} checked={kind === value} onChange={() => setKind(value)} /> {label}</label>
            ))}
          </fieldset>
          {kind === 'token' && (
            <TextField
              label="Token address" maxLength={60} value={token} onChange={setToken} problem={token ? tokenWrong : null}
              hint={asset && !tokenWrong ? `It calls itself “${asset.symbol}”; anyone can choose that name. It has ${asset.decimals} decimals.` : null}
            />
          )}
        </>
      ) },
      { id: 'limit', title: 'How much may it spend?', problem: problems[0]?.[1] ?? null, body: (
        <>
          {brought && (
            <p className={s.notice}>
              The limits come from the landing page. Check every number.
              {dropped.length > 0 && ` We could not read the ${listWords(dropped.map((f) => FIELD_WORDS[f]), 'and')} in the link.`}
            </p>
          )}
          <LimitFields draft={draft} onChange={setDraft} problems={problems} symbol={asset?.symbol ?? ''} />
        </>
      ) },
      { id: 'pay', title: 'Whom may it pay?', problem: payWrong, body: (
        <TextField label="Addresses it may pay, one on each line" rows={3} maxLength={4000} value={pay} onChange={setPay} problem={pay ? payWrong : null} />
      ) },
      { id: 'check', title: 'Check it', body: (
        <>
          {!wrong && <p className={s.say}>{policySentence({ agent: readAddress(agent), limits: toLimits(draft, asset.decimals), asset, end: `${draft.days.trim()} ${Number(draft.days) === 1 ? 'day' : 'days'} from the moment you sign` })}</p>}
          <p>Your wallet asks twice: first for the limit, then for {list.length === 1 ? 'the address' : `the ${list.length} addresses`} it may pay.</p>
          {wrong && <p className={s.stop}>{wrong}</p>}
          <div className={s.buttons}><button type="button" className={s.solid} disabled={Boolean(wrong)} onClick={begin}>Go to the two signatures</button></div>
        </>
      ) },
    ]}
    />
  );
}

function Steps({ v, contract, stop, plan, save }) {
  const { run, settle, busy } = useWriter();
  const client = usePublicClient({ chainId: chain.id });
  const [ended, setEnded] = useState(null); // how the last attempt went
  const read = (functionName, args) => ({ ...contract, functionName, args, chainId: chain.id });
  const { step, values: [policy, frozen, ...allowed] } = useReads([
    read('policyOf', [plan.agent, plan.asset]), read('agentFrozen', [plan.agent]),
    ...plan.recipients.map((to) => read('isRecipient', [plan.agent, to])),
  ]);
  // The chain decides what is done. The stored step covers the seconds before the reads catch up.
  const limitSet = plan.step === 2 || (step === 'done' && samePolicy(policy, plan.limits, plan.expiry));
  const all = limitSet && step === 'done' && allowed.every(Boolean);
  const asset = { symbol: plan.symbol, decimals: plan.decimals };

  // A transaction sent before a reload, or one that took very long: pick it up again.
  useEffect(() => {
    if (!plan.hash || busy || ended === 'slow') return undefined;
    let gone = false;
    settle(plan.hash).then(({ step: end }) => {
      if (gone) return;
      if (end === 'confirmed') save({ ...plan, step: 2, hash: plan.step === 2 ? plan.hash : null });
      else if (end === 'failed') save({ ...plan, hash: null });
      setEnded(end);
    });
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan.hash, busy]);

  const finish = (current, end) => {
    if (end !== 'slow' && end !== 'confirmed') save({ ...current, hash: null });
    setEnded(end);
  };
  const allow = async (current) => {
    const end = await run({
      title: 'Allow the addresses',
      say: recipientsSentence(plan.agent, plan.recipients, true),
      call: { ...contract, functionName: 'setRecipients', args: [plan.agent, plan.recipients, true] },
      onSent: (hash) => save({ ...current, hash }),
    });
    finish(current, end);
  };
  const setLimit = async () => {
    // counted from the chain's own time, because the contract compares with that
    const { timestamp } = await client.getBlock().catch(() => ({ timestamp: BigInt(v.time) }));
    const current = { ...plan, expiry: Number(timestamp) + plan.days * DAY };
    save(current);
    const end = await run({
      title: 'Set the limit',
      say: policySentence({ agent: plan.agent, limits: plan.limits, asset, end: localTime(current.expiry) }),
      call: { ...contract, functionName: 'setPolicy', args: policyArgs(plan.agent, plan.asset, plan.limits, current.expiry) },
      onSent: (hash) => save({ ...current, hash }),
    });
    if (end !== 'confirmed') { finish(current, end); return; }
    const next = { ...current, step: 2, hash: null };
    save(next);
    await allow(next);
  };

  const waiting = Boolean(plan.hash) && !all;
  const off = busy || waiting || Boolean(stop);
  return (
    <div className={s.two}>
      <ol className={s.steps}>
        <li data-done={limitSet || undefined} data-now={!limitSet || undefined}>
          <h3>1. Set the limit{limitSet && ': done'}</h3>
          <p className={s.say}>{!limitSet && <b>You sign: </b>}{policySentence({ agent: plan.agent, limits: plan.limits, asset, end: plan.expiry ? localTime(plan.expiry) : `${plan.days} ${plan.days === 1 ? 'day' : 'days'} from the moment you sign` })}</p>
          {plan.asset !== zeroAddress && <p className={s.hint}>Token {plan.asset}</p>}
          {!limitSet && <button type="button" className={s.solid} disabled={off} onClick={setLimit}>Set the limit</button>}
        </li>
        <li data-done={all || undefined} data-now={limitSet || undefined}>
          <h3>2. Allow the addresses{all && ': done'}</h3>
          <p className={s.say}>{!all && <b>You sign: </b>}{recipientsSentence(plan.agent, plan.recipients, true)}</p>
          {limitSet && !all && <button type="button" className={s.solid} disabled={off} onClick={() => allow(plan)}>Allow the addresses</button>}
          {!limitSet && <p className={s.hint}>Your wallet asks for this right after the first step is confirmed.</p>}
        </li>
      </ol>
      <div role="status">
        {stop && !all && <p className={s.stop}>{stop}</p>}
        {waiting && !busy && (
          <p>
            {ended === 'slow' ? 'The chain has not answered about this transaction yet.' : 'Waiting for a transaction you already sent.'}{' '}
            <a href={txLink(plan.hash)} target="_blank" rel="noreferrer">See it on Blockscout</a>
          </p>
        )}
        {limitSet && !all && !busy && !waiting && <p className={s.notice}>{NO_ADDRESS}</p>}
        {all && <p className={s.notice}>The agent can now spend within its limit.{frozen ? ' It is still frozen, so unfreeze it when you are ready.' : ''}</p>}
      </div>
      {!busy && (
        <button type="button" className={s.plain} onClick={() => save(null)}>
          {all ? 'Add another agent' : limitSet ? 'Close these steps and add addresses later' : waiting ? 'Close these steps' : 'Go back to the form'}
        </button>
      )}
    </div>
  );
}
