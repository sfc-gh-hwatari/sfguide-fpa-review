// Sample build entry: one static HTML per account, so a deep link or a reload opens it.
import { AccountView } from '@/components/account-view';
import { ACCOUNT_CODES } from '@/lib/sample/api';

export const dynamicParams = false;

export function generateStaticParams() {
  return ACCOUNT_CODES.map((code) => ({ code }));
}

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <AccountView code={code} />;
}
