import Console from '../../components/console/Console';
import { readDraft } from '../../lib/vault/forms';

export const metadata = { title: 'App · Sleet' };

export default async function AppPage({ searchParams }) {
  return <Console {...readDraft(await searchParams)} />;
}
