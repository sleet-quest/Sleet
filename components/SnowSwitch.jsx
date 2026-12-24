'use client';
import { useSnowHeld } from './Snow';
import s from './SnowSwitch.module.css';

/** Stops the snow and starts it again. `icon` is the square one in the header; the others carry their words. */
export default function SnowSwitch({ icon = false, className = '' }) {
  const { held, toggle } = useSnowHeld();
  const words = held ? 'Let it snow' : 'Hold the snow';
  return (
    <button
      type="button" className={`${s.switch} ${icon ? s.icon : ''} ${className}`} onClick={toggle}
      {...(icon && { 'aria-label': words, 'data-tip': words })}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {[0, 60, 120].map((turn) => <path key={turn} transform={`rotate(${turn} 12 12)`} d="M12 2V22M9 3.8L12 6.8L15 3.8M9 20.2L12 17.2L15 20.2" />)}
        {held && <path className={s.off} d="M3.5 3.5L20.5 20.5" />}
      </svg>
      {!icon && words}
    </button>
  );
}
