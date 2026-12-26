'use client';

import Link from 'next/link';
import type { ReturnModule } from '@/lib/api/returns';
import { useReturns } from '@/lib/hooks/useReturns';
import { formatCents } from '@/lib/utils/money';
import { t } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { DocumentAmount } from '@/components/CurrencyFields';
import { useListState } from '@/lib/hooks/useList';
import { StatusBadge } from '@/components/ui/status-badge';
import { returnLabel } from './labels';
import { DataTable } from '@/components/DataTable';

export function ReturnList({ module }: { module: ReturnModule }) {
  const label = returnLabel[module];
  const list = useListState('date_from', 'date_to');
  const returns = useReturns(module, list.filters);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t(label.title)}</h1>
      <DataTable
        list={list} query={returns} dates exportName={module === 'sales' ? 'sales-returns' : 'purchase-returns'} placeholder={t(label.search)} empty={t(label.empty)}
        rowClassName={(n) => (n.cancelled_on ? 'opacity-60' : undefined)}
        columns={[
          {
            label: t('Number'), sort: 'number', cell: (n) => (
              <>
                <Link href={`${label.path}/${n.id}`} className="font-medium text-brand underline-offset-4 hover:underline">{n.number}</Link>
                {n.cancelled_on && <StatusBadge status="cancelled" className="ms-2" />}
              </>
            ),
          },
          { label: t('Date'), sort: 'date', cell: (n) => formatDate(n.date) },
          { label: t(label.party), card: 'subtitle', cell: (n) => n.party?.name },
          { label: t(label.document), cell: (n) => n.document_number },
          { label: t('Total'), sort: 'total', end: true, cell: (n) => <DocumentAmount cents={n.total} currency={n.currency} base={n.base_total} /> },
          { label: t('Credit left'), end: true, cell: (n) => !!n.remaining && <span className="font-medium">{formatCents(n.remaining, n.currency)}</span> },
        ]}
        actions={(n) => [{ icon: 'visibility', label: t('View'), href: `${label.path}/${n.id}` }]}
      />
    </div>
  );
}
