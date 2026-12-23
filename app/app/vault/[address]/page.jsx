import VaultPage from '../../../../components/app/VaultPage';
import { readAddress, readDraft } from '../../../../lib/vault/forms';

export const metadata = { title: 'Vault · Sleet' };

export default async function Page({ params, searchParams }) {
  const { address } = await params;
  return <VaultPage address={readAddress(address)} {...readDraft(await searchParams)} />;
}
