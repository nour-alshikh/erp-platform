'use client';

import { Presence } from '@/components/ui/presence';
import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useBankAccount } from '@/lib/hooks/useBank';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { formatCents, formatNumber } from '@/lib/utils/money';
import { formatDate } from '@/lib/utils/dates';
import { t } from '@/lib/i18n';
import { ImportStatement } from '@/components/accounting/ImportStatement';
import { StatusBadge } from '@/components/ui/status-badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableEmpty } from '@/components/ui/table';
import { Icon } from '@/components/ui/icon';
import { PageSkeleton, TableSkeleton, TextSkeleton } from '@/components/ui/skeletons';

export default function BankAccountPage() {
  const { id } = useParams<{ id: string }>();
  const { data, isLoading } = useBankAccount(Number(id));
  const { hasPermission } = usePermissions();
  const [importing, setImporting] = useState(false);

  if (isLoading) return (
    <PageSkeleton back actions={['w-28', 'w-44']} note={<><TextSkeleton className="h-3 w-64" /><TextSkeleton line="mt-1 h-6" className="w-48" /></>}>
      <TableSkeleton cols="tnntb" />
    </PageSkeleton>
  );
  if (!data) return <p className="text-destructive">{t('Bank account not found.')}</p>;

  const { account, statements } = data;

  return (
    <div className="space-y-6">
      <Link href="/accounting/bank-accounts" className="text-sm text-muted-foreground hover:underline">{t('Back to bank accounts')}</Link>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">{account.code} · {account.name}</h1>
          <p className="text-sm text-muted-foreground">
            {[account.bank_name, account.account_number, account.iban].filter(Boolean).map((text, i) => <span key={i}>{i > 0 && ' · '}<bdi>{text}</bdi></span>)}
          </p>
          <p className="mt-1">{t('Balance in the books')}: <span className="font-semibold">{formatCents(account.balance)}</span></p>
        </div>
        <div className="flex gap-2">
          <Link href={`/accounting/ledger?account_id=${account.account_id}`} className={buttonVariants({ variant: 'outline' })}><Icon name="menu_book" />{t('Ledger')}</Link>
          {hasPermission('manage-journals') && !importing && <Button onClick={() => setImporting(true)}><Icon name="upload_file" />{t('Import statement')}</Button>}
        </div>
      </div>

      <Presence>{importing && <ImportStatement account={account} onCancel={() => setImporting(false)} />}</Presence>

      <div className="rounded-xl border bg-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('Period')}</TableHead>
              <TableHead className="text-end">{t('Opening balance')}</TableHead>
              <TableHead className="text-end">{t('Closing balance')}</TableHead>
              <TableHead>{t('Lines without a match')}</TableHead>
              <TableHead>{t('Status')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {statements.length ? statements.map((s) => (
              <TableRow key={s.id}>
                <TableCell>
                  <Link href={`/accounting/bank-statements/${s.id}`} className="font-medium text-brand underline-offset-4 hover:underline">
                    {formatDate(s.from_date)} – {formatDate(s.to_date)}
                  </Link>
                </TableCell>
                <TableCell className="text-end">{formatCents(s.opening_balance)}</TableCell>
                <TableCell className="text-end">{formatCents(s.closing_balance)}</TableCell>
                <TableCell>{t('{count} of {total}', { count: formatNumber(s.unmatched_count ?? 0), total: formatNumber(s.lines_count ?? 0) })}</TableCell>
                <TableCell><StatusBadge status={s.status} /></TableCell>
              </TableRow>
            )) : (
              <TableEmpty colSpan={5}>{t('No statements yet. Download one from the website of your bank, then import it here.')}</TableEmpty>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
