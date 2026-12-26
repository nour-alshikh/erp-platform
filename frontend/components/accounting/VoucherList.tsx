'use client';

import Link from 'next/link';
import type { VoucherType } from '@/lib/api/vouchers';
import { useParties, useVouchers } from '@/lib/hooks/useVouchers';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { t, term } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { DocumentAmount } from '@/components/CurrencyFields';
import { FilterSelect, ListFilters, ListPager } from '@/components/lists';
import { useListState } from '@/lib/hooks/useList';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableEmpty } from '@/components/ui/table';
import { methodLabel, voucherLabel } from './labels';
import { Icon } from '@/components/ui/icon';

export function VoucherList({ type }: { type: VoucherType }) {
  const { add, many, path } = voucherLabel[type];
  const partyType = type === 'receipt' ? 'customer' : 'vendor';
  const { hasPermission } = usePermissions();
  const list = useListState('party_id', 'method', 'status', 'date_from', 'date_to');
  const { data: parties } = useParties(partyType);
  const fixed = { type, party_type: list.filters.party_id ? partyType : '' };
  const vouchers = useVouchers({ ...list.filters, ...fixed });
  const rows = vouchers.data?.data;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t(many)}</h1>
        {hasPermission('manage-journals') && (
          <Link href={`${path}/new`} className={buttonVariants()}><Icon name="post_add" />{t(add)}</Link>
        )}
      </div>

      <ListFilters list={list} dates exportName={type === 'receipt' ? 'receipts' : 'payments'}
        exportFilters={{ party_type: fixed.party_type }} placeholder={t('Number, name or reference')}>
        <FilterSelect list={list} name="party_id" all={type === 'receipt' ? t('All customers and others') : t('All vendors and others')}
          options={(parties ?? []).map((p) => ({ value: p.id, label: p.name }))} />
        <FilterSelect list={list} name="method" all={t('All methods')} values={Object.keys(methodLabel)} />
        <FilterSelect list={list} name="status" all={t('All statuses')} values={['posted', 'cancelled']} />
      </ListFilters>

      {vouchers.isLoading ? (
        <TableSkeleton />
      ) : (
        <div className="rounded-xl border bg-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Number')}</TableHead>
                <TableHead>{t('Date')}</TableHead>
                <TableHead>{type === 'receipt' ? t('Received from') : t('Paid to')}</TableHead>
                <TableHead>{t('Method')}</TableHead>
                <TableHead>{t('Notes')}</TableHead>
                <TableHead>{t('Status')}</TableHead>
                <TableHead className="text-end">{t('Amount')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows?.length ? rows.map((v) => (
                <TableRow key={v.id}>
                  <TableCell className="font-mono text-sm">
                    <Link href={`/accounting/vouchers/${v.id}`} className="font-medium text-brand underline-offset-4 hover:underline">{v.number}</Link>
                  </TableCell>
                  <TableCell>{formatDate(v.date)}</TableCell>
                  <TableCell className="font-medium">{v.party?.name ?? v.counter_account?.name ?? '—'}</TableCell>
                  <TableCell>{t(methodLabel[v.method])}</TableCell>
                  <TableCell className="max-w-[200px] truncate text-muted-foreground">{v.notes ?? '—'}</TableCell>
                  <TableCell>
                    <Badge variant={v.status === 'posted' ? 'default' : 'destructive'}>{term(v.status)}</Badge>
                  </TableCell>
                  <TableCell className={`text-end font-medium ${v.status === 'cancelled' ? 'line-through text-muted-foreground' : ''}`}>
                    <DocumentAmount cents={v.amount} currency={v.currency} base={v.base_amount} />
                  </TableCell>
                </TableRow>
              )) : (
                <TableEmpty colSpan={7}>{list.filtered ? t('Nothing matches the filters.') : t('No vouchers yet.')}</TableEmpty>
              )}
            </TableBody>
          </Table>
        </div>
      )}
      <ListPager list={list} query={vouchers} />
    </div>
  );
}
