'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { parseAmount, showAmount } from '../../lib/amount';
import { VERDICTS } from '../../lib/contracts';
import { afterSpend, available, check, scaled, spentToday } from '../../lib/vault-rules';
import { blockStill } from '../../lib/stage/block';
import { useScene } from '../../lib/use-scene';
import Rise from '../Rise';
import Scene3D, { Still } from '../Scene3D';
import Overhang from './Overhang';
import s from './Pack.module.css';

const MILLI = 10n ** 15n; // the sliders move in steps of 0.001 ETH
const TOP = 50; // the tallest block, 0.05 ETH a day
const HOLDS = 250n * MILLI;
const START = 1_798_050_000; // any fixed moment works; "Next day" adds 24 hours
const DAY = 86_400;
const MARKETS = ['Open', 'Shut overnight', 'Weekend or holiday'];
const FROST = [0, 0.6, 0.95]; // how far up the sides the frost creeps
const STILL = [1200, 380]; // wider than any box it stands in, so only its sides are cut
const loadBlock = () => import('../../lib/stage/block');
const FRESH = { spentToday: 0n, spentTotal: 0n, day: 0 };

const eth = (value) => showAmount(value, 4);
const milli = (n) => showAmount(BigInt(n) * MILLI);

/** Moving one control pushes the others, so per spend <= per day <= total and weekends <= nights. */
function settle(limits, name, value) {
  const n = { ...limits, [name]: value };
  if (name === 'perSpend') n.perDay = Math.max(n.perDay, value);
  if (name === 'total') n.perDay = Math.min(n.perDay, value);
  n.total = Math.max(n.total, Math.ceil(n.perDay / 10) * 10);
  n.perSpend = Math.min(n.perSpend, n.perDay);
  if (name === 'night') n.weekend = Math.min(n.weekend, value);
  if (name === 'weekend') n.night = Math.max(n.night, value);
  return n;
}

function Slider({ label, show, ...rest }) {
  const id = useId();
  return (
    <div className={s.slider}>
      <label htmlFor={id}>{label}</label>
      <output htmlFor={id}>{show}</output>
      <input id={id} type="range" aria-valuetext={show} {...rest} />
    </div>
  );
}

export default function Pack() {
  const [limits, setLimits] = useState({ perSpend: 5, perDay: 20, total: 200, night: 50, weekend: 0 });
  const [phase, setPhase] = useState(0);
  const [days, setDays] = useState(0);
  const [spent, setSpent] = useState({ ...FRESH, balance: HOLDS });
  const [amount, setAmount] = useState('0.004');
  const [said, setSaid] = useState(null); // { id, verdict }
  const [covered, setCovered] = useState(false); // the 3D block is up, so the still one can rest
  const box = useRef(null);
  const tries = useRef(0);
  const amountId = useId();
  const saidId = useId();

  const now = START + days * DAY;
  const { balance, ...used } = spent;
  const policy = {
    ...used,
    perSpend: BigInt(limits.perSpend) * MILLI,
    perDay: BigInt(limits.perDay) * MILLI,
    lifetime: BigInt(limits.total) * MILLI,
    frostBps: limits.night * 100,
    deepBps: limits.weekend * 100,
    expiry: START + 365 * DAY * 100,
  };
  const vault = { frozen: false, agentFrozen: false, recipientAllowed: true, balance, policy };

  // The picture: height is today's limit, width is the part of it that is left.
  const picture = (v) => {
    const limit = scaled(v.policy.perDay, v.policy, phase);
    const gone = spentToday(v.policy, now);
    const rest = limit > gone ? limit - gone : 0n;
    return {
      limit, rest,
      high: Number(limit / 10n ** 12n) / (TOP * 1000),
      wide: limit ? Number((rest * 10_000n) / limit) / 10_000 : 0,
    };
  };
  const { limit, rest, high, wide } = picture(vault);
  const look = { high, open: limits.perDay / TOP, wide, frost: FROST[phase] };
  const scene = useRef({ ...look, turn: 0, event: null });
  useEffect(() => { Object.assign(scene.current, look); });
  useScene(box, { draw(progress) { scene.current.turn = progress; } });
  const paths = useRef(null);
  if (!covered || !paths.current) paths.current = blockStill(look, ...STILL);

  const change = (name) => (e) => {
    setLimits(settle(limits, name, Number(e.target.value)));
    setSaid(null);
  };
  const tryIt = (e) => {
    e.preventDefault();
    tries.current += 1; // its own count: `said` is cleared when a control moves
    const id = tries.current;
    const value = parseAmount(amount);
    if (value === null) {
      setSaid({ id, text: 'Write the amount like 0.004, with a point.' });
      return;
    }
    const verdict = check(vault, value, phase, now);
    if (verdict !== 0) {
      setSaid({ id, verdict });
      scene.current.event = { id, crack: true };
      return;
    }
    const next = afterSpend(vault, value, now);
    setSpent({ balance: next.balance, spentToday: next.policy.spentToday, spentTotal: next.policy.spentTotal, day: next.policy.day });
    setSaid({ id, verdict });
    scene.current.event = { id, cut: { from: wide, to: picture(next).wide } };
  };
  const nextDay = () => { setDays(days + 1); setSaid(null); };
  const again = () => { setSpent({ ...FRESH, balance: HOLDS }); setSaid(null); };

  const words = said && (said.text ?? VERDICTS[said.verdict][1]);

  return (
    <section id="bank" className={s.scene} data-ground="snowfield">
      <div className={s.head}>
        <Rise as="h2" className={s.title} lines={['Pack your own limit.']} />
        <Rise as="p" className={s.lead} delay={90}>Move a control and watch what the agent may spend today. Then try a spend against it.</Rise>
      </div>

      <Rise delay={180}>
      <div className={s.controls}>
        <Slider label="Most per spend" show={`${milli(limits.perSpend)} ETH`} min="1" max={TOP} value={limits.perSpend} onChange={change('perSpend')} />
        <Slider label="Most per day" show={`${milli(limits.perDay)} ETH`} min="1" max={TOP} value={limits.perDay} onChange={change('perDay')} />
        <Slider label="Total, ever" show={`${milli(limits.total)} ETH`} min="10" max="500" step="10" value={limits.total} onChange={change('total')} />
        <Slider label="Kept overnight" show={`${limits.night}%`} min="0" max="100" step="5" value={limits.night} onChange={change('night')} />
        <Slider label="Kept at weekends" show={`${limits.weekend}%`} min="0" max="100" step="5" value={limits.weekend} onChange={change('weekend')} />
        <fieldset className={s.market}>
          <legend>New York is</legend>
          {MARKETS.map((name, i) => (
            <label key={name}>
              <input type="radio" name="market" checked={phase === i} onChange={() => { setPhase(i); setSaid(null); }} />
              <span>{name}</span>
            </label>
          ))}
        </fieldset>
      </div>
      </Rise>

      <Rise className={s.bench} delay={270}>
        <div className={s.window} data-snow="12">
          <p className={s.left}><span>Left today</span> <b>{eth(rest)}</b> of {eth(limit)} ETH</p>
          <div ref={box}>
            <Scene3D
              className={s.ice} state={scene} load={loadBlock} onReady={setCovered}
              label={`A block of ice on a copper base. Its height is today’s limit, ${eth(limit)} ETH, and its width is the ${eth(rest)} ETH of it that is left.`}
            >
              <Still paths={paths.current} w={STILL[0]} h={STILL[1]} />
            </Scene3D>
          </div>
        </div>
        <p className={s.key}>
          The block is as tall as today’s limit and as wide as what is left of it.
          {phase > 0 && limits.perDay > 0 && <> The gilt outline is the limit while New York is open, {milli(limits.perDay)} ETH.</>}
        </p>

        <form className={s.try} onSubmit={tryIt} noValidate>
          <label htmlFor={amountId}>Amount to try, in ETH</label>
          <input
            id={amountId} type="text" inputMode="decimal" autoComplete="off" maxLength={24} value={amount}
            aria-describedby={saidId} onChange={(e) => setAmount(e.target.value)}
          />
          <button type="submit" className={s.go}>Try this spend</button>
          <p id={saidId} className={s.said} role="status" data-no={said && said.verdict !== 0 ? '' : undefined}>
            {words ?? `The most that would pass right now is ${eth(available(vault, phase, now))} ETH.`}
          </p>
        </form>

        <dl className={s.sums}>
          <div><dt>Spent today</dt><dd>{eth(spentToday(policy, now))}</dd></div>
          <div><dt>Spent in total</dt><dd>{eth(policy.spentTotal)}</dd></div>
          <div><dt>Example vault holds</dt><dd>{eth(balance)}</dd></div>
        </dl>
        <div className={s.more}>
          <button type="button" onClick={nextDay}>Go to the next day</button>
          <button type="button" onClick={again}>Clear the spends</button>
        </div>
        <p className={s.note}>Same rules as the contract. Nothing here touches a wallet.</p>
        <noscript><p className={s.note}>The controls need JavaScript.</p></noscript>
      </Rise>
      <Overhang />
    </section>
  );
}
