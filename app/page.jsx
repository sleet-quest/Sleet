import LateWallet from '../components/LateWallet';
import SiteHeader from '../components/SiteHeader';
import CrystalLayer, { FallProvider } from '../components/scenes/CrystalLayer';
import Features from '../components/scenes/Features';
import Hero from '../components/scenes/Hero';
import WindLine from '../components/scenes/WindLine';
import Shards from '../components/scenes/Shards';
import FrozenClock from '../components/scenes/FrozenClock';
import Pack from '../components/scenes/Pack';
import Storm from '../components/scenes/Storm';
import Words from '../components/scenes/Words';
import Record from '../components/scenes/Record';
import Checks from '../components/scenes/Checks';
import ThinIce from '../components/scenes/ThinIce';
import Ending from '../components/scenes/Ending';
import Footer from '../components/scenes/Footer';
import { contractsReady, factory, tokenAddress } from '../lib/contracts';
import { CONTRACT_SOURCE, onBlockscout } from '../lib/links';
import { normalDay, weekendAfter } from '../lib/market/words';

export const dynamic = 'force-dynamic'; // the example day follows today's date

export default function Page() {
  const now = Math.floor(Date.now() / 1000);
  const day = normalDay(now);
  return (
    <>
      <SiteHeader Wallet={LateWallet} />
      <main>
        <FallProvider>
          <CrystalLayer>
            <Hero token={tokenAddress} />
            <Features day={day} />
            <WindLine />
            <Shards />
          </CrystalLayer>
          <FrozenClock day={day} weekend={weekendAfter(day.open)} />
          <Pack />
          <Storm />
          <Words />
          <Record />
          <Checks deployed={contractsReady} />
          <ThinIce />
          <Ending contracts={contractsReady ? onBlockscout(factory.address) : CONTRACT_SOURCE} />
        </FallProvider>
      </main>
      <Footer city now={now} />
    </>
  );
}
