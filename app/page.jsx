import CrystalLayer from '../components/scenes/CrystalLayer';
import Hero from '../components/scenes/Hero';
import WindLine from '../components/scenes/WindLine';
import Shards from '../components/scenes/Shards';
import FrozenClock from '../components/scenes/FrozenClock';
import { tokenAddress } from '../lib/contracts';
import { normalDay, weekendAfter } from '../lib/market/words';

export default function Page() {
  const day = normalDay(Math.floor(Date.now() / 1000));
  return (
    <main>
      <CrystalLayer>
        <Hero token={tokenAddress} />
        <WindLine />
        <Shards />
      </CrystalLayer>
      <FrozenClock day={day} weekend={weekendAfter(day.open)} />
    </main>
  );
}
