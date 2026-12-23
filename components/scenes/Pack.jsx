'use client';
import { useId, useRef, useState } from 'react';
import { parseAmount, showAmount } from '../../lib/amount';
import { VERDICTS } from '../../lib/contracts';
import { useScene } from '../../lib/use-scene';
import { afterSpend, available, check, scaled, spentToday } from '../../lib/vault-rules';
import Overhang from './Overhang';
import s from './Pack.module.css';

const MILLI = 10n ** 15n; // the sliders move in steps of 0.001 ETH
const TOP = 50; // the tallest bank, 0.05 ETH a day
const HOLDS = 250n * MILLI;
const START = 1_798_050_000; // any fixed moment works; "Next day" adds 24 hours
const DAY = 86_400;
const MARKETS = ['Open', 'Shut overnight', 'Weekend or holiday'];
const LANDINGS = [24, 58, 41, 74];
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

const Bank = () => (
  <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
    <path d="M0 100V3.4C7 1 13 .6 21 1.8S35 4 43 2.6 57 0 66 .9 80 4.2 88 3 97 1.6 100 2.2V100Z" className={s.snow} />
    <path d="M0 100V34C16 30 27 37 42 33S71 29 82 33 95 34 100 31V100Z" className={s.shade} />
  </svg>
);

export default function Pack() {
  const root = useRef(null);
  useScene(root); // nothing to draw, but it lets the heading follow the wind
  const [limits, setLimits] = useState({ perSpend: 5, perDay: 20, total: 200, night: 50, weekend: 0 });
  const [phase, setPhase] = useState(0);
  const [days, setDays] = useState(0);
  const [spent, setSpent] = useState({ ...FRESH, balance: HOLDS });
  const [amount, setAmount] = useState('0.004');
  const [said, setSaid] = useState(null); // { id, verdict, cut?, flake? }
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

  const change = (name) => (e) => {
    setLimits(settle(limits, name, Number(e.target.value)));
    setSaid(null);
  };
  const tryIt = (e) => {
    e.preventDefault();
    const id = (said?.id ?? 0) + 1;
    const value = parseAmount(amount);
    if (value === null) {
      setSaid({ id, text: 'Write the amount like 0.004, with a point.' });
      return;
    }
    const verdict = check(vault, value, phase, now);
    if (verdict !== 0) {
      const x = LANDINGS[id % LANDINGS.length];
      setSaid({ id, verdict, flake: { x, y: x / 100 < wide ? high * 100 : 0 } });
      return;
    }
    const next = afterSpend(vault, value, now);
    setSpent({ balance: next.balance, spentToday: next.policy.spentToday, spentTotal: next.policy.spentTotal, day: next.policy.day });
    setSaid({ id, verdict, cut: { from: picture(next).wide, to: wide, high } });
  };
  const nextDay = () => { setDays(days + 1); setSaid(null); };
  const again = () => { setSpent({ ...FRESH, balance: HOLDS }); setSaid(null); };

  const words = said && (said.text ?? VERDICTS[said.verdict][1]);

  return (
    <section ref={root} className={s.scene} data-ground="snowfield">
      <div className={s.head}>
        <h2 className={s.title}>Pack your own limit.</h2>
        <p className={s.lead}>Move a control and watch what the agent may spend today. Then try a spend against it.</p>
      </div>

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

      <div className={s.bench}>
        <div className={s.window} data-snow="12">
          <p className={s.left}><span>Left today</span> <b>{eth(rest)}</b> of {eth(limit)} ETH</p>
          <div className={s.glass} aria-hidden="true">
          {[10, 20, 30, 40].map((n) => <i key={n} className={s.mark} style={{ bottom: `${(n / TOP) * 100}%` }}>{milli(n)}</i>)}
          <div className={s.air}>
            <div className={s.keep} style={{ transform: `translateX(${(wide - 1) * 100}%)` }}>
              <div className={s.hold} style={{ transform: `translateX(${(1 - wide) * 100}%)` }}>
                <div className={s.bank} style={{ transform: `translateY(${(1 - high) * 100}%)` }}><Bank /></div>
              </div>
            </div>
            <i className={s.open} style={{ transform: `translateY(${(1 - limits.perDay / TOP) * 100}%)` }} />
            {said?.cut && (
              <div key={said.id} className={s.slab} style={{ left: `${said.cut.from * 100}%`, width: `${(said.cut.to - said.cut.from) * 100}%`, height: `${said.cut.high * 100}%` }} />
            )}
            {said?.flake && (
              <div key={said.id} className={s.fall} style={{ left: `${said.flake.x}%`, bottom: `${said.flake.y}%` }}>
                <svg viewBox="-24 -24 48 48">
                  {[0, 60, 120, 180, 240, 300].map((a) => <path key={a} d="M0 0V-21M0-11L6-17M0-11L-6-17" transform={`rotate(${a})`} />)}
                </svg>
              </div>
            )}
          </div>
          </div>
          <div className={s.shelf} />
        </div>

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
      </div>
      <Overhang />
    </section>
  );
}
