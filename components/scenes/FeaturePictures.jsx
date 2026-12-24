'use client';
import { useId, useState } from 'react';
import { showAmount } from '../../lib/amount';
import { VERDICTS } from '../../lib/contracts';
import { AT, EXAMPLE, SPEND } from '../../lib/feature-examples';
import { marketWords, newYork, timeWords } from '../../lib/market/words';
import { ferns, seeded } from '../../lib/opening/ice';
import { useNow } from '../../lib/use-now';
import { afterSpend, available, check, scaled, spentToday } from '../../lib/vault-rules';
import s from './Features.module.css';

const eth = (value) => showAmount(value, 3);
const part = (a, b) => Number((a * 10_000n) / b) / 10_000;
const once = afterSpend(EXAMPLE, SPEND, AT);

/** Three limits drawn to one scale, so the same spend cuts the same length out of each. */
export function Spend() {
  const [vault, setVault] = useState(once);
  const [verdict, setVerdict] = useState(0);
  const { policy: p } = vault;
  const bars = [
    ['One spend', p.perSpend, SPEND],
    ['Today', p.perDay, spentToday(p, AT)],
    ['Total', p.lifetime, p.spentTotal],
  ];
  const spend = () => {
    const answer = check(vault, SPEND, 0, AT);
    setVerdict(answer);
    if (answer === 0) setVault(afterSpend(vault, SPEND, AT));
  };
  const again = () => { setVault(once); setVerdict(0); };
  return (
    <>
      <span className={s.example}>Example</span>
      <dl className={s.bars}>
        {bars.map(([name, limit, used]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{eth(used)} of {eth(limit)} ETH</dd>
            <dd className={s.bar} aria-hidden="true" style={{ width: `${part(limit, p.lifetime) * 100}%` }}><i style={{ transform: `scaleX(${part(used, limit)})` }} /></dd>
          </div>
        ))}
      </dl>
      <div className={s.try}>
        <button type="button" className={s.press} onClick={spend}>Spend {eth(SPEND)} ETH</button>
        <button type="button" className={s.plain} onClick={again}>Start again</button>
        <p role="status">{verdict ? `Refused. ${VERDICTS[verdict][1]}` : `Paid. ${eth(p.perDay - spentToday(p, AT))} ETH is left today.`}</p>
      </div>
    </>
  );
}

const DAY = 1440;
const percent = (minutes) => `${(minutes / DAY) * 100}%`;

/** One trading day, midnight to midnight. The mark for now comes from the calendar, not from the example. */
export function DayLine({ opens, closes }) {
  const now = useNow();
  const at = now === null ? null : newYork(now).minutes;
  const [full, half] = [0, 1].map((phase) => scaled(EXAMPLE.policy.perDay, EXAMPLE.policy, phase));
  const [high, low] = [18, 59]; // percent from the top: the half limit stands half as high
  return (
    <>
      <span className={s.example}>Example</span>
      <div className={s.day}>
        <svg viewBox="0 0 1440 100" preserveAspectRatio="none" aria-hidden="true">
          <path d={`M0 100V${low}H${opens}V${high}H${closes}V${low}H1440V100Z`} className={s.under} />
          <path d={`M0 ${low}H${opens}M${closes} ${low}H1440`} className={s.shut} />
          <path d={`M${opens} ${low}V${high}H${closes}V${low}`} className={s.awake} />
        </svg>
        <p className={s.level} style={{ left: percent((opens + closes) / 2), top: `${high}%` }}>{eth(full)} ETH a day</p>
        <p className={s.level} style={{ left: percent((closes + DAY) / 2), top: `${low}%` }}>{eth(half)}</p>
        {at !== null && <i className={s.now} style={{ left: percent(at) }}><b data-left={at > DAY / 2 || undefined}>now</b></i>}
      </div>
      <p className={s.hours}>
        <span style={{ left: percent(opens) }}>{timeWords(opens)}</span>
        <span style={{ left: percent(closes) }}>{timeWords(closes)}</span>
      </p>
      <p className={s.note}>
        {now === null ? 'A normal trading day in New York.' : `Right now it is ${timeWords(at)} in New York. By the calendar the market is ${marketWords(now).market}.`}
      </p>
    </>
  );
}

const ICE = [300, 300];
const LINES = ferns(...ICE, seeded(1224)).map((level) =>
  level.map((line) => { const [a, b, c, d] = line.map((v) => Math.round(v)); return `M${a} ${b}L${c} ${d}`; }).join(''));

/** The switch ices over its own panel. */
export function Freeze() {
  const [frozen, setFrozen] = useState(false);
  const id = useId();
  const vault = { ...EXAMPLE, agentFrozen: frozen };
  return (
    <div className={s.icebox} data-frozen={frozen || undefined}>
      <svg className={s.ice} viewBox={`0 0 ${ICE.join(' ')}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        {LINES.map((d, i) => <path key={i} d={d || undefined} strokeWidth={[2, 1.4, 1, 0.7, 0.5][i]} />)}
      </svg>
      <span className={s.example}>Example</span>
      <p className={s.can} id={id} role="status"><small>This agent can spend</small> {eth(available(vault, 0, AT))} ETH</p>
      <button type="button" role="switch" aria-checked={frozen} aria-describedby={id} className={s.switch} onClick={() => setFrozen(!frozen)}>
        <span className={s.box} aria-hidden="true"><i /></span>Freeze agent
      </button>
    </div>
  );
}
