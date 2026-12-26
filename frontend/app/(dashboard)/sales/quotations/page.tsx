'use client';

import Link from 'next/link';
import { useQuotations, useConvertQuotation } from '@/lib/hooks/useSales';
import { formatCents } from '@/lib/utils/money';
import { confirm } from '@/components/ui/confirm';
import { t } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { buttonVariants } from '@/components/ui/button';
import { PermissionGate } from '@/components/layout/PermissionGate';
import { StatusBadge } from '@/components/ui/status-badge';
import { apiError } from '@/components/forms';
import { toast } from 'sonner';
import { FilterSelect } from '@/components/lists';
import { useListState } from '@/lib/hooks/useList';
import { Icon } from '@/components/ui/icon';
import { DataTable } from '@/components/DataTable';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { usePdfAction } from '@/components/PdfButton';

export default function QuotationsPage() {
  const { hasPermission } = usePermissions();
  const list = useListState('status', 'date_from', 'date_to');
  const quotations = useQuotations(list.filters);
  const convertMutation = useConvertQuotation();
  const pdf = usePdfAction();

  async function handleConvert(id: number) {
    if (!(await confirm({ title: t('Convert this quotation to a Sales Order?'), action: t('Make the order'), icon: 'add_shopping_cart' }))) return;
    convertMutation.mutate(id, {
      onSuccess: () => toast.success(t('Sales order created')),
      onError: (e: any) => toast.error(apiError(e, t('Failed'))),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t('Quotations')}</h1>
        <PermissionGate permission="create-sales">
          <Link href="/sales/quotations/new" className={buttonVariants()}>
            <Icon name="post_add" />{t('New Quotation')}
          </Link>
        </PermissionGate>
      </div>

      <DataTable
        list={list} query={quotations} dates exportName="quotations" placeholder={t('Number or customer')}
        empty={t('No quotations yet.')}
        filters={<FilterSelect list={list} name="status" all={t('All statuses')} values={['draft', 'accepted']} />}
        columns={[
          { label: '#', sort: 'id', cell: (q) => <span className="font-medium">QT-{q.id}</span> },
          { label: t('Customer'), sort: 'customer.name', card: 'subtitle', cell: (q) => q.customer?.name },
          { label: t('Date'), sort: 'date', cell: (q) => formatDate(q.date) },
          { label: t('Valid Until'), sort: 'valid_until', cell: (q) => formatDate(q.valid_until) },
          { label: t('Status'), sort: 'status', card: 'badge', cell: (q) => <StatusBadge status={q.status} /> },
          { label: t('Total'), sort: 'total', end: true, cell: (q) => <span className="font-medium">{formatCents(q.total, q.currency)}</span> },
        ]}
        actions={(q) => [
          q.status === 'draft' && hasPermission('manage-invoices')
            && { icon: 'shopping_cart_checkout', label: t('Make an order'), pending: convertMutation.isPending, onSelect: () => handleConvert(q.id) },
          pdf({ type: 'quotation', source_id: q.id }),
        ]}
      />
    </div>
  );
}
