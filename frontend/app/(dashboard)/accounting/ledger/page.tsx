import { LedgerView } from '@/components/accounting/LedgerView';

/** A server page, so ?account_id= is known on a direct visit too. */
export default function LedgerPage({ searchParams }: { searchParams: { account_id?: string } }) {
  const accountId = searchParams.account_id ?? '';
  return <LedgerView key={accountId} initialAccountId={accountId} />;
}
