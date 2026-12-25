import Console from '../../../../components/console/Console';
import { readAddress, readDraft } from '../../../../lib/vault/forms';

export const metadata = { title: 'Vault · Sleet' };

export default async function Page({ params, searchParams }) {
  const given = readAddress((await params).address);
  return <Console given={given} odd={!given} {...readDraft(await searchParams)} />;
}
