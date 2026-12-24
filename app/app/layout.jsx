import { headers } from 'next/headers';
import Footer from '../../components/scenes/Footer';
import SiteHeader from '../../components/SiteHeader';
import HeaderWallet from '../../components/HeaderWallet';
import WalletProvider from '../../components/WalletProvider';
import { WriterProvider } from '../../components/app/Writer';

// The wallet lives here and not in the root layout, so the front page does not carry it.
export default async function AppLayout({ children }) {
  const cookie = (await headers()).get('cookie');
  return (
    <WalletProvider cookie={cookie}>
      <WriterProvider>
        <SiteHeader Wallet={HeaderWallet} />
        {children}
        <Footer />
      </WriterProvider>
    </WalletProvider>
  );
}
