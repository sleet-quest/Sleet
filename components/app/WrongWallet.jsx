'use client';
import { useState } from 'react';
import { useAppKit, useDisconnect } from '@reown/appkit/react';
import { short } from '../../lib/vault/words';
import s from './app.module.css';

/** The connected wallet does not own this vault: whose it is, who is here, and the way to change that. */
export default function WrongWallet({ owner, account }) {
  const { open } = useAppKit();
  const { disconnect } = useDisconnect();
  const [failed, setFailed] = useState(false);
  // a wallet offers its accounts again only after it has been disconnected
  const change = async () => {
    setFailed(false);
    try {
      await disconnect();
      await open({ view: 'Connect' });
    } catch {
      setFailed(true);
    }
  };
  return (
    <div className={s.wallet}>
      <div>
        <h2>This wallet does not own the vault</h2>
        <p>Only the owner can deposit, withdraw or change it here. Connect the owner’s wallet.</p>
        <dl>
          <div><dt>Owner</dt><dd title={owner}>{short(owner)}</dd></div>
          <div><dt>Connected</dt><dd title={account}>{short(account)}</dd></div>
        </dl>
        <p role="status">{failed && 'The wallet did not disconnect. Choose the owner’s account in the wallet itself.'}</p>
      </div>
      <button type="button" className={s.solid} onClick={change}>Change wallet</button>
    </div>
  );
}
