import VaultList from '../../components/app/VaultList';
import { readDraft } from '../../lib/vault/forms';

export const metadata = { title: 'Your vaults · Sleet' };

export default async function AppPage({ searchParams }) {
  return <VaultList {...readDraft(await searchParams)} />;
}
