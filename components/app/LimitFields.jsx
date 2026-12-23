'use client';
import { useId } from 'react';
import s from './app.module.css';

const FIELDS = [
  ['perSpend', 'Most per spend'], ['perDay', 'Most per day'], ['lifetime', 'Total, ever'],
  ['frostPercent', 'Kept overnight', '%'], ['deepPercent', 'Kept at weekends', '%'], ['days', 'Lasts from now', 'days'],
];

/** The six numbers of a limit. `problems` is what draftProblems said; it shows under fields that hold text. */
export default function LimitFields({ draft, onChange, problems, symbol }) {
  const id = useId();
  return (
    <div className={s.fields}>
      {FIELDS.map(([field, label, unit]) => {
        const problem = draft[field].trim() ? problems.find(([name]) => name === field)?.[1] : null;
        return (
          <div key={field} className={s.field}>
            <label htmlFor={id + field}>{label}</label>
            <div className={s.entry}>
              <input
                id={id + field} type="text" inputMode="decimal" autoComplete="off" maxLength={40} value={draft[field]}
                aria-invalid={Boolean(problem)} aria-describedby={`${id}${field}why`}
                onChange={(e) => onChange({ ...draft, [field]: e.target.value })}
              />
              <span aria-hidden="true">{unit ?? symbol}</span>
            </div>
            <p id={`${id}${field}why`} className={s.problem}>{problem}</p>
          </div>
        );
      })}
    </div>
  );
}

export function TextField({ label, value, onChange, problem, unit, hint, rows, ...rest }) {
  const id = useId();
  const Tag = rows ? 'textarea' : 'input';
  return (
    <div className={s.field}>
      <label htmlFor={id}>{label}</label>
      <div className={s.entry}>
        <Tag
          id={id} {...(rows ? { rows } : { type: 'text' })} autoComplete="off" spellCheck={false} value={value}
          aria-invalid={Boolean(problem)} aria-describedby={`${id}why`} onChange={(e) => onChange(e.target.value)} {...rest}
        />
        {unit && <span aria-hidden="true">{unit}</span>}
      </div>
      <p id={`${id}why`} className={problem ? s.problem : s.hint}>{problem ?? hint}</p>
    </div>
  );
}
