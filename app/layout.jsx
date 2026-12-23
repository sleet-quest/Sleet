import { headers } from 'next/headers';
import '@fontsource-variable/anybody/wdth.css';
import '@fontsource-variable/instrument-sans';
import '@fontsource-variable/martian-mono';
import '../styles/tokens.css';
import './globals.css';
import Snow from '../components/Snow';
import Opening from '../components/Opening';
import WalletProvider from '../components/WalletProvider';
import { openingScript } from '../lib/opening/script';

export const metadata = {
  title: 'Sleet',
  description: 'Vaults that tighten an AI agent’s spending limits when the market shuts.',
};
export const viewport = { themeColor: '#2f1810' };

export default async function Layout({ children }) {
  const cookie = (await headers()).get('cookie');
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: openingScript }} />
      </head>
      <body>
        <WalletProvider cookie={cookie}>
          <Snow>
            <Opening />
            {children}
          </Snow>
        </WalletProvider>
      </body>
    </html>
  );
}
