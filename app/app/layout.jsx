import { headers } from 'next/headers';
import Bar from '../../components/app/Bar';
import Footer from '../../components/scenes/Footer';
import WalletButton from '../../components/WalletButton';
import WalletProvider from '../../components/WalletProvider';
import { WriterProvider } from '../../components/app/Writer';

// The wallet lives here and not in the root layout, so the front page does not carry it.
export default async function AppLayout({ children }) {
  const cookie = (await headers()).get('cookie');
  return (
    <WalletProvider cookie={cookie}>
      <WriterProvider>
        <Bar Wallet={WalletButton} />
        {children}
        <Footer />
      </WriterProvider>
    </WalletProvider>
  );
}
