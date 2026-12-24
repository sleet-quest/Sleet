import { clock, factory, registry, vault } from '../../../../lib/contracts';
import { zeroAddress } from 'viem';

const ABIS = {
  'SleetClock.json': clock.abi,
  'SleetRegistry.json': registry.abi,
  'SleetVault.json': vault(zeroAddress).abi,
  'SleetVaultFactory.json': factory.abi,
};
export const dynamicParams = false;
export const generateStaticParams = () => Object.keys(ABIS).map((name) => ({ name }));

export async function GET(_, { params }) {
  const { name } = await params;
  return new Response(JSON.stringify(ABIS[name], null, 1), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}"` },
  });
}
