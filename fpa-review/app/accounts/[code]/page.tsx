import { AccountView } from '@/components/account-view';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <AccountView code={code} />;
}
