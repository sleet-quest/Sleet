import { headers } from 'next/headers';
import Footer from '../scenes/Footer';
import SiteHeader from '../SiteHeader';
import HeaderWallet from '../HeaderWallet';
import WalletProvider from '../WalletProvider';
import { WriterProvider } from './Writer';

// The wallet lives here and not in the root layout, so the front page does not carry it.
export async function AppFrame({ footer = true, children }) {
  const cookie = (await headers()).get('cookie');
  return (
    <WalletProvider cookie={cookie}>
      <WriterProvider>
        <SiteHeader Wallet={HeaderWallet} />
        {children}
        {footer && <Footer />}
      </WriterProvider>
    </WalletProvider>
  );
}

/** The layout of the pages with a wallet that scroll like any other: agents, paper run, operator. */
export default function WalletLayout({ children }) {
  return <AppFrame>{children}</AppFrame>;
}
