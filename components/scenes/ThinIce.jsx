import Rise from '../Rise';
import Overhang from './Overhang';
import s from './ThinIce.module.css';

const LINES = [
  'Nobody outside has audited this code. A deployed contract cannot be patched.',
  'If you lose the owner wallet, the vault’s money is gone. There is no recovery.',
  'The limits cap what an agent can spend. They do not judge whether a spend was wise.',
  'The daily limit resets at midnight UTC, so two days’ limits can be spent within minutes around it.',
  'The calendar is written by the Sleet key holder. Sessions can be added and never changed. With no new sessions after 2027, every vault stays in deep freeze and owners can still withdraw.',
  'An agent’s model, prompt and price are what its builder declared.',
];

export default function ThinIce() {
  return (
    <section id="risks" className={s.scene} data-ground="ember">
      <Rise as="h2" className={s.title} lines={['Where the ice is thin.']} />
      <Rise as="p" className={s.lede} delay={90}>Six things to know before you put money in.</Rise>
      <ul className={s.list}>
        {LINES.map((line, i) => (
          <Rise as="li" key={line} delay={(i % 2) * 90}><p>{line}</p></Rise>
        ))}
      </ul>
      <Overhang />
    </section>
  );
}
