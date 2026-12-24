'use client';
import { createContext, useCallback, useContext, useId, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { getAddress } from 'viem';
import { useAccount, useConfig, usePublicClient } from 'wagmi';
import { getWalletClient } from 'wagmi/actions';
import { chain } from '../../lib/wallet/config';
import { explain } from '../../lib/vault/errors';
import { simulate } from '../../lib/vault/send';
import s from './app.module.css';

const Writer = createContext(null);
export const useWriter = () => useContext(Writer);
export const txLink = (hash) => `https://robinhoodchain.blockscout.com/tx/${hash}`;
const PATIENCE = 120_000;

/** Tells our server about a confirmed transaction. If this fails, the indexer finds it later. */
const tell = (hash) => fetch('/api/sync', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ hash }), signal: AbortSignal.timeout(20_000),
}).catch(() => {});

/** One transaction at a time for the whole page, with one place that says where it stands. */
export function WriterProvider({ children }) {
  const config = useConfig();
  const { address: account } = useAccount();
  const client = usePublicClient({ chainId: chain.id });
  const queries = useQueryClient();
  const router = useRouter();
  const lock = useRef(false);
  const [tx, setTx] = useState(null); // { step, title, say, hash, text }

  const refresh = useCallback(() => {
    queries.invalidateQueries();
    setTimeout(() => queries.invalidateQueries(), 2_500); // the RPC can be a moment behind
  }, [queries]);

  /** Waits for a sent transaction. 'confirmed', 'failed', or 'slow' when there is no answer yet. */
  const settle = useCallback(async (hash, onReceipt) => {
    try {
      let cancelled = false;
      const receipt = await client.waitForTransactionReceipt({
        hash, timeout: PATIENCE, onReplaced: ({ reason }) => { cancelled = reason !== 'repriced'; },
      });
      const good = receipt.status === 'success' && !cancelled;
      if (good) {
        onReceipt?.(receipt);
        tell(receipt.transactionHash).then(() => router.refresh());
      }
      refresh();
      return { step: good ? 'confirmed' : 'failed', hash: receipt.transactionHash, cancelled };
    } catch (error) {
      console.warn('[receipt]', error?.name);
      return { step: 'slow', hash };
    }
  }, [client, refresh, router]);

  /**
   * `title` names it, `say` is what the wallet is asked to sign, `call` goes to simulate().
   * Resolves to 'confirmed', 'failed', 'rejected', 'slow', or 'busy' when another one is on its way.
   */
  const run = useCallback(async ({ title, say, call, onSent, onReceipt }) => {
    if (lock.current) return 'busy';
    lock.current = true;
    const show = (step, more) => setTx({ step, title, say, ...more });
    let sent = false;
    try {
      show('checking');
      const wallet = await getWalletClient(config, { account, chainId: chain.id });
      const request = await simulate(client, getAddress(account), call);
      if (await wallet.getChainId() !== chain.id) {
        show('failed', { text: 'Your wallet is on another network. Switch to Robinhood Chain and try again.' });
        return 'failed';
      }
      show('wallet');
      const hash = await wallet.sendTransaction({ ...request, chain });
      sent = true;
      onSent?.(hash);
      show('sent', { hash });
      const end = await settle(hash, onReceipt);
      show(end.step, { hash: end.hash, text: end.cancelled ? 'It was replaced or cancelled in your wallet.' : 'The chain refused it. Nothing changed, but the network fee was paid.' });
      return end.step;
    } catch (error) {
      if (sent) return 'slow';
      const { kind, text } = explain(error);
      if (kind === 'failed') console.warn('[write]', error?.name);
      show(kind === 'rejected' ? 'rejected' : 'failed', { text });
      return kind === 'rejected' ? 'rejected' : 'failed';
    } finally {
      lock.current = false;
    }
  }, [account, client, config, settle]);

  const busy = ['checking', 'wallet', 'sent'].includes(tx?.step);
  const value = useMemo(() => ({ run, settle, busy, tx, clear: () => setTx(null) }), [run, settle, busy, tx]);
  return <Writer.Provider value={value}>{children}</Writer.Provider>;
}

const HEAD = {
  checking: 'Checking that this will work', wallet: 'Check your wallet', sent: 'Sent, waiting for the chain',
  confirmed: 'Confirmed', failed: 'Not done', rejected: 'Rejected by you', slow: 'No answer from the chain yet',
};

/** Where the current transaction stands. It stays at the top of the window. */
export function TxStrip() {
  const { tx, busy, clear } = useWriter();
  return (
    <div className={s.strip} role="status" data-step={tx?.step}>
      {tx && (
        <>
          <p>
            <b>{HEAD[tx.step]}.</b> {tx.title}.{' '}
            {tx.step === 'wallet' && <>It asks you to sign: {tx.say}</>}
            {(tx.step === 'failed' || tx.step === 'rejected') && tx.text}
            {tx.step === 'slow' && 'It may still go through. Look at it on Blockscout before you try again.'}
          </p>
          {tx.hash && <a href={txLink(tx.hash)} target="_blank" rel="noreferrer">See it on Blockscout</a>}
          {!busy && <button type="button" className={s.plain} onClick={clear}>Close</button>}
        </>
      )}
    </div>
  );
}

/** A write: the sentence that will be signed, and the button. `stop` says why it cannot be pressed. */
export function Act({ label, say, stop, make, quiet, onEnd, children }) {
  const { run, busy } = useWriter();
  const id = useId();
  const press = async () => {
    const end = await run({ title: label, say, ...make() });
    onEnd?.(end);
  };
  return (
    <div className={s.act}>
      {!stop && say && <p id={id} className={s.say}><b>You sign:</b> {say}</p>}
      {stop && <p id={id} className={s.stop}>{stop}</p>}
      <div className={s.buttons}>
        <button type="button" className={quiet ? s.outline : s.solid} disabled={busy || Boolean(stop)} aria-describedby={say || stop ? id : undefined} onClick={press}>{label}</button>
        {children}
      </div>
    </div>
  );
}
