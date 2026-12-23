import s from './shared.module.css';

/** The engine drifts the top edge of a ground; this gives the bottom edge the same uneven line. */
export default function Overhang() {
  return (
    <svg className={s.overhang} viewBox="0 0 1200 30" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 0H1200V12C1140 26 1085 4 1010 12S880 30 800 19 660 5 580 15 430 29 340 17 190 6 120 17 40 24 0 14Z" />
    </svg>
  );
}
