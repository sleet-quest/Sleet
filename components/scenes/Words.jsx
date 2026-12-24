'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { MAX_TEXT, parseLimit } from '../../lib/assist-parse';
import { draftLink, draftProblems, listWords } from '../../lib/draft';
import Rise from '../Rise';
import s from './Words.module.css';

const SAMPLE = 'Let my agent spend 0.01 ETH a day, half overnight, nothing at weekends, for 30 days';
const FORM = [
  ['perSpend', 'Most per spend', 'ETH', 'a limit per spend'],
  ['perDay', 'Most per day', 'ETH', 'a daily limit'],
  ['lifetime', 'Total', 'ETH', 'a total'],
  ['frostPercent', 'Kept overnight', '%', 'a share for the night'],
  ['deepPercent', 'Kept at weekends', '%', 'a share for weekends'],
  ['days', 'Lasts', 'days', 'a number of days'],
];
const EMPTY = Object.fromEntries(FORM.map(([field]) => [field, '']));
const FLIGHT = 620;
const STAGGER = 110;

function missed({ missing, unread }) {
  const out = [];
  if (missing.length === FORM.length) out.push('I did not catch any limit in that. Set them below.');
  else if (missing.length) {
    const names = FORM.filter(([field]) => missing.includes(field)).map((f) => f[3]);
    out.push(`I did not catch ${listWords(names)}. Set ${missing.length > 1 ? 'them' : 'one'} below.`);
  }
  if (unread.length) out.push(`I could not place ${listWords(unread.map((t) => `“${t}”`), 'and')}.`);
  return out;
}

const ENGINES = {
  model: 'Read by a small AI model and checked against your words. Check every number.',
  rules: 'Read by fixed rules. Check every number.',
  local: 'Our server did not answer, so fixed rules in your browser read it. Check every number.',
};

/** Asks the server, and reads the sentence here when that fails. */
async function readLimit(text) {
  try {
    const reply = await fetch('/api/assist', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }), signal: AbortSignal.timeout(25_000),
    });
    if (reply.ok) return await reply.json();
  } catch {
    // offline or too slow: the same rules are here too
  }
  return { engine: 'local', ...parseLimit(text) };
}

/** The text again, with the understood pieces marked. It sits exactly under the textarea's own letters. */
function Mirror({ text, parts }) {
  const out = [];
  let at = 0;
  for (const { field, start, end } of parts) {
    out.push(text.slice(at, start), <span key={start} data-part={field}>{text.slice(start, end)}</span>);
    at = end;
  }
  return <>{out}{text.slice(at)}{'\u200b'}</>;
}

export default function Words() {
  const root = useRef(null);
  const mirror = useRef(null);
  const inputs = useRef({});
  const [text, setText] = useState(SAMPLE);
  const [read, setRead] = useState(null); // the last parse, while the text has not changed since
  const [draft, setDraft] = useState(EMPTY);
  const [begun, setBegun] = useState(false);
  const [busy, setBusy] = useState(false);
  const asked = useRef(0); // the newest question; typing makes an older answer worthless
  const id = useId();

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const mine = ++asked.current;
    setBusy(true);
    const result = await readLimit(text);
    if (mine !== asked.current) return;
    setBusy(false);
    setRead(result);
    setDraft({ ...EMPTY, ...result.values });
    setBegun(true);
  };

  // Each understood piece slides from the sentence to its field, and the field's value waits for it.
  useEffect(() => {
    if (!read || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const running = [];
    const flying = [];
    const base = root.current.getBoundingClientRect();
    const starts = read.parts.map(({ field }) => {
      const el = mirror.current.querySelector(`[data-part="${field}"]`);
      return { field, text: el.textContent, size: getComputedStyle(el).fontSize, from: el.getClientRects()[0], to: inputs.current[field].getBoundingClientRect() };
    });
    starts.forEach(({ field, text: words, size, from, to }, i) => {
      const ghost = document.createElement('span');
      ghost.className = s.ghost;
      ghost.setAttribute('aria-hidden', 'true');
      ghost.textContent = words;
      Object.assign(ghost.style, { left: `${from.left - base.left}px`, top: `${from.top - base.top}px`, fontSize: size });
      root.current.append(ghost);
      flying.push(ghost);
      const delay = 180 + i * STAGGER;
      const go = `translate(${to.left - from.left + 12}px, ${to.top - from.top + 8}px) scale(0.45)`;
      running.push(ghost.animate(
        [{ transform: 'none', opacity: 1 }, { transform: go, opacity: 1, offset: 0.85 }, { transform: go, opacity: 0 }],
        { duration: FLIGHT, delay, easing: 'cubic-bezier(0.5, 0, 0.15, 1)', fill: 'both' },
      ));
      running.push(inputs.current[field].animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, delay: delay + FLIGHT * 0.85, fill: 'backwards' }));
    });
    const done = setTimeout(() => flying.forEach((el) => el.remove()), 400 + FLIGHT + starts.length * STAGGER);
    return () => {
      clearTimeout(done);
      running.forEach((a) => a.cancel());
      flying.forEach((el) => el.remove());
    };
  }, [read]);

  const problems = begun ? draftProblems(draft) : [];
  const ready = begun && problems.length === 0;

  return (
    <section ref={root} className={s.scene} id="words">
      <Rise as="h2" className={s.title} lines={['Say it in words.']} />
      <Rise as="p" className={s.lede} delay={90}>Type a limit the way you would say it. The numbers land in the fields, and you check each one.</Rise>
      <div className={s.desk}>
      <Rise delay={180}>
      <form className={s.say} onSubmit={submit}>
        <label htmlFor={`${id}text`}>Describe the limit you want</label>
        <div className={s.sheet} data-snow="14">
          <div ref={mirror} className={s.mirror} aria-hidden="true"><Mirror text={text} parts={read?.parts ?? []} /></div>
          <textarea
            id={`${id}text`} rows={1} maxLength={MAX_TEXT} spellCheck={false} value={text}
            onChange={(e) => { setText(e.target.value); setRead(null); asked.current += 1; setBusy(false); }}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) submit(e); }}
          />
        </div>
        <button type="submit" className={s.read} aria-disabled={busy}>{busy ? 'Reading this limit' : 'Read this limit'}</button>
        <span className={s.how}>Sent to our server, read there by a small AI model or by fixed rules, and not stored.</span>
      </form>

      <div className={s.heard} role="status">{read && [ENGINES[read.engine], ...missed(read)].map((line) => <p key={line}>{line}</p>)}</div>
      </Rise>

      <Rise delay={270}>
      <div className={s.limit} data-snow="14">

      <div className={s.form} role="group" aria-label="The limit, to correct">
        {FORM.map(([field, label, unit]) => {
          const problem = problems.find(([name]) => name === field)?.[1];
          return (
            <div key={field} className={s.field}>
              <label htmlFor={id + field}>{label}</label>
              <div className={s.entry}>
                <input
                  id={id + field} ref={(el) => { inputs.current[field] = el; }} type="text" inputMode="decimal"
                  autoComplete="off" maxLength={24} value={draft[field]} aria-invalid={Boolean(problem)}
                  aria-describedby={`${id}${field}why`}
                  onChange={(e) => { setDraft({ ...draft, [field]: e.target.value }); setBegun(true); }}
                />
                <span aria-hidden="true">{unit}</span>
              </div>
              <p id={`${id}${field}why`}>{problem}</p>
            </div>
          );
        })}
      </div>
      <div className={s.end}>
        {ready
          ? <a className={s.use} href={draftLink(draft)}>Use this in a vault</a>
          : <a className={s.use} role="link" aria-disabled="true" aria-describedby={`${id}why`}>Use this in a vault</a>}
        <p id={`${id}why`}>
          {ready ? 'You check it again there and sign it with your own wallet.' : 'Fill in every field first.'} Sleet is unaudited.
        </p>
      </div>
      </div>
      </Rise>
      </div>
      <noscript><p className={s.how}>Reading a sentence needs JavaScript.</p></noscript>
    </section>
  );
}
