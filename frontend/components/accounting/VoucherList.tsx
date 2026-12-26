'use client';

import Link from 'next/link';
import type { VoucherType } from '@/lib/api/vouchers';
import { useParties, useVouchers } from '@/lib/hooks/useVouchers';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { t } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { StatusBadge } from '@/components/ui/status-badge';
import { buttonVariants } from '@/components/ui/button';
import { DocumentAmount } from '@/components/CurrencyFields';
import { FilterSelect } from '@/components/lists';
import { useListState } from '@/lib/hooks/useList';
import { methodLabel, voucherLabel } from './labels';
import { Icon } from '@/components/ui/icon';
import { DataTable } from '@/components/DataTable';

export function VoucherList({ type }: { type: VoucherType }) {
  const { add, many, path } = voucherLabel[type];
  const partyType = type === 'receipt' ? 'customer' : 'vendor';
  const { hasPermission } = usePermissions();
  const list = useListState('party_id', 'method', 'status', 'date_from', 'date_to');
  const { data: parties } = useParties(partyType);
  const fixed = { type, party_type: list.filters.party_id ? partyType : '' };
  const vouchers = useVouchers({ ...list.filters, ...fixed });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t(many)}</h1>
        {hasPermission('manage-journals') && (
          <Link href={`${path}/new`} className={buttonVariants()}><Icon name="post_add" />{t(add)}</Link>
        )}
      </div>

      <DataTable
        list={list} query={vouchers} dates exportName={type === 'receipt' ? 'receipts' : 'payments'} exportFilters={{ party_type: fixed.party_type }}
        placeholder={t('Number, name or reference')} empty={t('No vouchers yet.')}
        filters={<>
          <FilterSelect list={list} name="party_id" all={type === 'receipt' ? t('All customers and others') : t('All vendors and others')}
            options={(parties ?? []).map((p) => ({ value: p.id, label: p.name }))} />
          <FilterSelect list={list} name="method" all={t('All methods')} values={Object.keys(methodLabel)} />
          <FilterSelect list={list} name="status" all={t('All statuses')} values={['posted', 'cancelled']} />
        </>}
        columns={[
          { label: t('Number'), sort: 'number', cell: (v) => <Link href={`/accounting/vouchers/${v.id}`} className="font-medium text-brand underline-offset-4 hover:underline">{v.number}</Link> },
          { label: t('Date'), sort: 'date', cell: (v) => formatDate(v.date) },
          { label: type === 'receipt' ? t('Received from') : t('Paid to'), card: 'subtitle', cell: (v) => v.party?.name ?? v.counter_account?.name },
          { label: t('Method'), sort: 'method', cell: (v) => t(methodLabel[v.method]) },
          { label: t('Notes'), card: 'wide', className: 'max-w-[200px] truncate text-muted-foreground', cell: (v) => v.notes },
          { label: t('Status'), sort: 'status', card: 'badge', cell: (v) => <StatusBadge status={v.status} /> },
          {
            label: t('Amount'), sort: 'amount', end: true, cell: (v) => (
              <span className={v.status === 'cancelled' ? 'text-muted-foreground line-through' : 'font-medium'}>
                <DocumentAmount cents={v.amount} currency={v.currency} base={v.base_amount} />
              </span>
            ),
          },
        ]}
        actions={(v) => [{ icon: 'visibility', label: t('View'), href: `/accounting/vouchers/${v.id}` }]}
      />
    </div>
  );
}
