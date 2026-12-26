'use client';

import { useOrders, useConvertOrder } from '@/lib/hooks/useSales';
import { formatCents } from '@/lib/utils/money';
import { confirm } from '@/components/ui/confirm';
import { t } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { StatusBadge } from '@/components/ui/status-badge';
import { apiError } from '@/components/forms';
import { toast } from 'sonner';
import { FilterSelect } from '@/components/lists';
import { useListState } from '@/lib/hooks/useList';
import { DataTable } from '@/components/DataTable';
import { usePermissions } from '@/lib/hooks/usePermissions';

export default function SalesOrdersPage() {
  const { hasPermission } = usePermissions();
  const list = useListState('status', 'date_from', 'date_to');
  const orders = useOrders(list.filters);
  const convertMutation = useConvertOrder();

  async function handleConvert(id: number) {
    if (!(await confirm({ title: t('Create an invoice from this sales order?'), action: t('Create the invoice'), icon: 'receipt_long' }))) return;
    convertMutation.mutate(id, {
      onSuccess: () => toast.success(t('Invoice created')),
      onError: (e: any) => toast.error(apiError(e, t('Failed'))),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t('Sales Orders')}</h1>
      </div>

      <DataTable
        list={list} query={orders} dates exportName="sales-orders" placeholder={t('Number or customer')}
        empty={t('No sales orders yet. Convert a quotation to create one.')}
        filters={<FilterSelect list={list} name="status" all={t('All statuses')} values={['confirmed', 'invoiced']} />}
        columns={[
          { label: '#', sort: 'id', cell: (o) => <span className="font-medium">SO-{o.id}</span> },
          { label: t('Customer'), sort: 'customer.name', card: 'subtitle', cell: (o) => o.customer?.name },
          { label: t('Date'), sort: 'date', cell: (o) => formatDate(o.date) },
          { label: t('Status'), sort: 'status', card: 'badge', cell: (o) => <StatusBadge status={o.status} /> },
          { label: t('Total'), sort: 'total', end: true, cell: (o) => <span className="font-medium">{formatCents(o.total, o.currency)}</span> },
        ]}
        actions={(o) => [
          !o.invoice_id && o.status !== 'invoiced' && hasPermission('manage-invoices')
            && { icon: 'receipt_long', label: t('Make an invoice'), pending: convertMutation.isPending, onSelect: () => handleConvert(o.id) },
        ]}
      />
    </div>
  );
}
