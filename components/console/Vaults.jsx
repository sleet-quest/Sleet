'use client';
import { useState } from 'react';
import { isAddressEqual, parseEventLogs } from 'viem';
import { factory } from '../../lib/contracts';
import { money, short } from '../../lib/vault/words';
import { chain } from '../../lib/wallet/config';
import app from '../app/app.module.css';
import { ETH, isActive, useAgents, useReads, useVault } from '../app/use-chain';
import { Act } from '../app/Writer';
import { Pager } from './Deck';
import s from './Console.module.css';

const at = (functionName, args) => ({ ...factory, functionName, args, chainId: chain.id });

function Row({ address, chosen, onPick }) {
  const v = useVault(address);
  const { step, agents } = useAgents(address);
  const words = { reading: 'Reading', failed: 'Could not read' };
  return (
    <button type="button" className={s.vault} aria-pressed={chosen} title={address} onClick={() => onPick(address)}>
      <b>{short(address)}</b>
      <span>{words[v.step] ?? money(v.balance, ETH)}</span>
      <span>{words[v.step] ?? (v.frozen ? 'frozen' : 'open')}, {words[step] ?? words[v.step] ?? `active agents: ${agents.filter((a) => isActive(a, v.time)).length}`}</span>
      <i>{chosen ? 'In use' : 'Use this one'}</i>
    </button>
  );
}

/** The one write of the factory. `most` is how many vaults a wallet may have. */
function Create({ stop, account, count, most, onMade }) {
  const { step, values: [cap] } = useReads([at('ethCap')]);
  const full = most !== undefined && count >= most;
  return (
    <>
      <ul className={app.facts}>
        <li><b>The owner is fixed for good.</b> It is the wallet that creates the vault. If you lose that wallet, the money in the vault is lost too.</li>
        <li>
          <b>There is a cap.</b>{' '}
          {cap !== undefined ? `A vault takes deposits up to ${money(cap, ETH)}.` : step === 'failed' ? 'The cap could not be read from the chain just now.' : 'The cap is read from the factory contract.'}
        </li>
        <li><b>The code is unaudited.</b> Nobody outside has checked it, and a deployed vault cannot be patched. Use an amount you can lose.</li>
      </ul>
      <Act
        label="Create a vault" stop={stop ?? (full ? 'This wallet cannot create another vault.' : null)}
        say={account && `Create a new, empty vault that only ${account} can ever own. It moves no money.`}
        make={() => ({
          call: { ...factory, functionName: 'createVault' },
          onReceipt: ({ logs }) => {
            const [event] = parseEventLogs({ abi: factory.abi, eventName: 'VaultCreated', logs: logs.filter((l) => isAddressEqual(l.address, factory.address)) });
            if (event) onMade(event.args.vault);
          },
        })}
      />
    </>
  );
}

/** Choose one of the wallet's vaults, or make one. */
export default function Vaults({ list, vault, account, stop, onPick }) {
  const [making, setMaking] = useState(false);
  const { values: [most] } = useReads([at('MAX_VAULTS')]);
  if (list.step === 'reading') return <p>Reading your vaults from the chain.</p>;
  if (list.step === 'failed') return <p>Your vaults could not be read from the chain. This page tries again every 15 seconds.</p>;
  const made = (address) => { setMaking(false); onPick(address); };
  if (making || !list.vaults.length) {
    return (
      <div className={app.edit}>
        {list.vaults.length > 0 && <p className={app.crumb}><button type="button" className={app.plain} onClick={() => setMaking(false)}>Back to your vaults</button></p>}
        <Create stop={stop} account={account} count={list.vaults.length} most={most} onMade={made} />
      </div>
    );
  }
  return (
    <div className={app.fill}>
      <div><button type="button" className={app.plain} onClick={() => setMaking(true)}>Create another vault{most !== undefined && ` (${list.vaults.length} of ${most} used)`}</button></div>
      <Pager list={[...list.vaults].reverse()} tall={104} name="Your vaults">
        {(rows) => <div className={s.vaults}>{rows.map((address) => <Row key={address} address={address} chosen={address === vault} onPick={onPick} />)}</div>}
      </Pager>
    </div>
  );
}
