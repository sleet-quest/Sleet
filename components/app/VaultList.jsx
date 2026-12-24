'use client';
import { useEffect, useRef, useState } from 'react';
import { isAddressEqual, parseEventLogs } from 'viem';
import { contractsReady, factory } from '../../lib/contracts';
import { FIELDS } from '../../lib/assist-parse';
import { FIELD_WORDS, listWords } from '../../lib/draft';
import { chain } from '../../lib/wallet/config';
import { money, short } from '../../lib/vault/words';
import { WEATHER_WORDS } from '../../lib/market/words';
import { PHASES } from '../../lib/market/clock';
import WalletButton from '../WalletButton';
import Overhang from '../scenes/Overhang';
import VaultLink from './VaultLink';
import { Act, TxStrip } from './Writer';
import { ETH, isActive, useAgents, useReads, useStand, useVault } from './use-chain';
import s from './app.module.css';

const at = (functionName, args) => ({ ...factory, functionName, args, chainId: chain.id });
const withDraft = (address, draft) => {
  const given = draft ? FIELDS.filter((field) => draft[field]).map((field) => [field, draft[field]]) : [];
  return `/app/vault/${address}${given.length ? `?${new URLSearchParams(given)}` : ''}`;
};

function Row({ address, draft }) {
  const v = useVault(address);
  const { step, agents } = useAgents(address);
  const state = { reading: 'Reading', failed: 'Could not read' }[v.step];
  return (
    <li className={s.vault}>
      <VaultLink href={withDraft(address, draft)} title={address} opening={`Opening ${short(address)}`}>{short(address)}</VaultLink>
      <dl>
        <div><dt>Balance</dt><dd>{state ?? money(v.balance, ETH)}{v.stale && !state && ', may be old'}</dd></div>
        <div><dt>State</dt><dd>{state ?? (v.frozen ? 'frozen' : 'open')}</dd></div>
        <div><dt>Active agents</dt><dd>{{ reading: 'Reading', failed: 'Could not read' }[step] ?? state ?? agents.filter((a) => isActive(a, v.time)).length}</dd></div>
        <div><dt>Phase</dt><dd>{state ?? WEATHER_WORDS[PHASES[v.phase]]}</dd></div>
      </dl>
    </li>
  );
}

function Vaults({ account, draft }) {
  const { step, values: [vaults] } = useReads([at('vaultsOf', [account])]);
  if (step === 'reading') return <p>Reading your vaults from the chain.</p>;
  if (step === 'failed') return <p>Your vaults could not be read from the chain. This page tries again every 15 seconds.</p>;
  if (!vaults.length) return <p>This wallet has no vault yet.</p>;
  return <ul className={s.vaults}>{vaults.map((address) => <Row key={address} address={address} draft={draft} />)}</ul>;
}

/** What to do right after a vault is made. It stands above the list and takes the focus, so the page goes to it. */
function Ready({ address, draft }) {
  const title = useRef(null);
  useEffect(() => title.current.focus(), []);
  return (
    <div className={s.ready}>
      <h2 ref={title} tabIndex={-1}>Your vault is ready</h2>
      <p>Its address is {address}. It is empty until you deposit.</p>
      <VaultLink className={s.solid} href={withDraft(address, draft)} opening="Opening the new vault">Open the new vault</VaultLink>
    </div>
  );
}

function Create({ stop, account, made, onMade }) {
  const { step, values: [cap] } = useReads(contractsReady ? [at('ethCap')] : []);
  const mine = useReads(contractsReady && account && !stop ? [at('vaultsOf', [account]), at('MAX_VAULTS')] : []);
  const [vaults, most] = mine.values;
  const full = vaults && vaults.length >= most;
  return (
    <section className={s.section} data-ground="snowfield">
      <h2>Create a vault</h2>
      <ul className={s.facts}>
        <li><b>The owner is fixed for good.</b> It is the wallet that creates the vault. If you lose that wallet, the money in the vault is lost too.</li>
        <li>
          <b>There is a cap.</b>{' '}
          {cap !== undefined ? `A vault takes deposits up to ${money(cap, ETH)}.` : step === 'failed' ? 'The cap could not be read from the chain just now.' : 'The cap is read from the factory contract.'}
        </li>
        <li><b>The code is unaudited.</b> Nobody outside has checked it, and a deployed vault cannot be patched. Use an amount you can lose.</li>
      </ul>
      {vaults && <p className={s.count}>This wallet has {vaults.length} of the {String(most)} vaults it may have.</p>}
      <Act
        label="Create a vault" quiet={Boolean(made || vaults?.length)} stop={stop ?? (full ? 'This wallet cannot create another vault.' : null)}
        say={account && `Create a new, empty vault that only ${account} can ever own. It moves no money.`}
        make={() => ({
          call: { ...factory, functionName: 'createVault' },
          onReceipt: ({ logs }) => {
            const [event] = parseEventLogs({ abi: factory.abi, eventName: 'VaultCreated', logs: logs.filter((l) => isAddressEqual(l.address, factory.address)) });
            if (event) onMade(event.args.vault);
          },
        })}
      />
      <Overhang />
    </section>
  );
}

export default function VaultList({ draft, dropped }) {
  const { address, reason } = useStand();
  const [made, setMade] = useState(null); // { owner, vault }
  const mine = made && made.owner === address ? made.vault : null;
  const looking = reason === 'Looking for your wallet.';
  return (
    <main className={s.main}>
      <TxStrip />
      <section className={s.section}>
        <h1 className={s.title}>Your vaults</h1>
        {draft && (
          <p className={s.notice}>
            You brought a limit from the landing page. {address ? 'Open the vault it is for, and it will be filled in there.' : 'It is filled in once you open a vault.'}
            {dropped.length > 0 && ` We could not read the ${listWords(dropped.map((f) => FIELD_WORDS[f]), 'and')} in the link.`}
          </p>
        )}
        {mine && <Ready key={mine} address={mine} draft={draft} />}
        {!contractsReady ? <p>Contracts are not deployed yet.</p>
          : looking ? <p>{reason}</p>
            : reason ? (
              <div className={s.gate}>
                <p>{address ? 'Your wallet is on another network.' : 'A vault holds your money and lets AI agents spend only what you allow.'}</p>
                <WalletButton className={s.solid} />
              </div>
            ) : <Vaults account={address} draft={draft} />}
        <noscript><p>This page reads the chain in your browser, so it needs JavaScript.</p></noscript>
      </section>
      <Create key={address} stop={reason} account={address} made={mine} onMade={(vault) => setMade({ owner: address, vault })} />
    </main>
  );
}
