'use client';
import { useId, useState } from 'react';
import { formatUnits, zeroAddress } from 'viem';
import { amountProblem, parseAmount } from '../../lib/amount';
import { addressProblem, readAddress } from '../../lib/vault/forms';
import { money } from '../../lib/vault/words';
import Deck from '../console/Deck';
import { TextField } from './LimitFields';
import { Act } from './Writer';
import { ETH, useTokens } from './use-chain';
import s from './app.module.css';

export function Deposit({ v, stop }) {
  const [text, setText] = useState('');
  const room = v.ethCap > v.balance ? v.ethCap - v.balance : 0n;
  const amount = parseAmount(text);
  const problem = amountProblem(text) ?? (amount > room ? `There is room for ${money(room, ETH)} more.` : null);
  return (
    <Deck cards={[
      { id: 'amount', title: 'How much ETH?', problem, body: (
        <>
          <p>Room left under the cap: <b>{money(room, ETH)}</b> of {money(v.ethCap, ETH)}. The code is unaudited, so deposit only what you can lose.</p>
          <TextField label="Amount" unit="ETH" inputMode="decimal" maxLength={40} value={text} onChange={setText} problem={text ? problem : null} />
          <p className={s.hint}>To add another token, send it from your wallet to the vault address, like any other transfer. The cap counts ETH only.</p>
        </>
      ) },
      { id: 'sign', title: 'Check it and sign', body: (
        <Act
          label="Deposit" stop={stop ?? problem}
          say={!problem && `Send ${money(amount, ETH)} from your wallet to this vault, ${v.address}.`}
          make={() => ({ call: { to: v.address, value: amount } })}
          onEnd={(end) => end === 'confirmed' && setText('')}
        />
      ) },
    ]}
    />
  );
}

export function Withdraw({ v, contract, stop, tokens }) {
  const id = useId();
  const [choice, setChoice] = useState(zeroAddress);
  const [other, setOther] = useState('');
  const [text, setText] = useState('');
  const [to, setTo] = useState(v.owner);
  const typed = choice === 'other' ? readAddress(other) : null;
  const more = useTokens(typed && typed !== zeroAddress ? [typed] : [], v.address);
  const known = { ...tokens, [zeroAddress]: { ...ETH, balance: v.balance } };

  const pick = choice === 'other' ? typed : choice;
  const found = pick && (known[pick] ?? more[pick]);
  // A token may have a balance and not say its decimals. The owner can still take it out, counted in whole units.
  const bare = Boolean(found && found.decimals === null && found.balance !== null);
  const asset = bare ? { ...found, symbol: 'of its smallest unit', decimals: 0 } : found;
  const tokenProblem = choice === 'other' ? addressProblem(other)
    ?? (!asset ? 'Reading this token.' : asset.decimals === null || asset.balance === null ? 'This address does not answer like a token.' : null) : null;
  const usable = asset && !tokenProblem && asset.decimals !== null && asset.balance !== null;
  const amount = usable ? parseAmount(text, asset.decimals) : null;
  // an empty vault is said before any amount is typed: no amount would work
  const emptyVault = v.balance === 0n && Object.values(tokens).every((t) => t.asset === zeroAddress || t.balance === 0n);
  const none = !usable || asset.balance > 0n ? null
    : pick === zeroAddress && emptyVault ? 'This vault is empty. Deposit first.' : `The vault holds no ${bare ? 'units of this token' : asset.symbol}.`;
  const amountWrong = none ?? (usable ? amountProblem(text, asset.decimals) ?? (amount > asset.balance ? `The vault holds ${money(asset.balance, asset)}.` : null) : null);
  const toWrong = addressProblem(to, { [v.address]: 'The vault cannot pay itself.' });
  const receiver = readAddress(to);
  const problem = tokenProblem ?? (usable ? null : 'This token could not be read.') ?? amountWrong ?? toWrong;

  return (
    <Deck cards={[
      { id: 'asset', title: 'What do you want to take out?', problem: tokenProblem ?? (usable ? none : 'This token could not be read.'), body: (
        <>
          <p>Any asset, at any time, also while the vault is frozen or New York is shut.</p>
          <div className={s.field}>
            <label htmlFor={id}>Asset</label>
            <div className={s.entry}>
              <select id={id} value={choice} onChange={(e) => { setChoice(e.target.value); setText(''); }}>
                <option value={zeroAddress}>ETH</option>
                {Object.values(tokens).filter((t) => t.asset !== zeroAddress).map((t) => <option key={t.asset} value={t.asset}>{t.symbol}, {t.asset}</option>)}
                <option value="other">Another token</option>
              </select>
            </div>
          </div>
          {choice === 'other' && <TextField label="Token address" maxLength={60} value={other} onChange={(x) => { setOther(x); setText(''); }} problem={other ? tokenProblem : null} />}
          {usable && <p className={s.hint}>The vault holds {money(asset.balance, asset)}.</p>}
          {usable && pick !== zeroAddress && (
            <p className={s.hint}>
              Token {pick}. {bare ? 'It does not say how many decimals it has, so the amount is in its smallest unit.' : `It calls itself “${asset.symbol}”; anyone can choose that name.`}
            </p>
          )}
        </>
      ) },
      { id: 'amount', title: 'How much?', problem: amountWrong, body: (
        <>
          <TextField label="Amount" unit={bare ? 'smallest unit' : usable ? asset.symbol : ''} inputMode="decimal" maxLength={60} value={text} onChange={setText} problem={text ? amountWrong : null} hint={usable ? `The vault holds ${money(asset.balance, asset)}.` : null} />
          {usable && asset.balance > 0n && <button type="button" className={s.plain} onClick={() => setText(formatUnits(asset.balance, asset.decimals))}>Use the whole balance</button>}
        </>
      ) },
      { id: 'to', title: 'Where to?', problem: toWrong, body: (
        <TextField label="To" maxLength={60} value={to} onChange={setTo} problem={toWrong} hint={receiver === v.owner ? 'This is the owner’s wallet.' : 'This is not the owner’s wallet. A payment cannot be called back.'} />
      ) },
      { id: 'sign', title: 'Check it and sign', body: (
        <Act
          label="Withdraw" stop={stop ?? problem}
          say={!problem && `Send ${money(amount, asset)}${pick === zeroAddress ? '' : ` (token ${pick})`} from the vault to ${receiver}.`}
          make={() => ({ call: { ...contract, functionName: 'withdraw', args: [pick, receiver, amount] } })}
          onEnd={(end) => end === 'confirmed' && setText('')}
        />
      ) },
    ]}
    />
  );
}
