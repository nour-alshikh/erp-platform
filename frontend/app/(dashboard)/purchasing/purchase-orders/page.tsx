'use client';

import Link from 'next/link';
import { usePurchaseOrders, useDeletePurchaseOrder, useSendPurchaseOrder } from '@/lib/hooks/usePurchasing';
import { formatCents } from '@/lib/utils/money';
import { confirm } from '@/components/ui/confirm';
import { t } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { buttonVariants } from '@/components/ui/button';
import { PermissionGate } from '@/components/layout/PermissionGate';
import { StatusBadge } from '@/components/ui/status-badge';
import { toast } from 'sonner';
import { FilterSelect } from '@/components/lists';
import { useListState } from '@/lib/hooks/useList';
import { Icon } from '@/components/ui/icon';
import { DataTable } from '@/components/DataTable';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { usePdfAction } from '@/components/PdfButton';

export default function PurchaseOrdersPage() {
  const { hasPermission } = usePermissions();
  const list = useListState('status', 'date_from', 'date_to');
  const orders = usePurchaseOrders(list.filters);
  const deleteMutation = useDeletePurchaseOrder();
  const sendMutation   = useSendPurchaseOrder();
  const pdf = usePdfAction();

  async function handleDelete(id: number) {
    if (!(await confirm({ title: t('Delete {name}?', { name: `PO-${id}` }), text: t('This cannot be undone.'), action: t('Delete'), icon: 'delete', danger: true }))) return;
    deleteMutation.mutate(id, {
      onSuccess: () => toast.success(t('Purchase order deleted')),
      onError:   () => toast.error(t('Failed to delete purchase order')),
    });
  }

  async function handleSend(id: number) {
    if (!(await confirm({ title: t('Mark {name} as sent?', { name: `PO-${id}` }), text: t('You can then receive its goods. It cannot be edited or deleted afterwards.'), action: t('Mark as sent'), icon: 'send' }))) return;
    sendMutation.mutate(id, {
      onSuccess: () => toast.success(t('Purchase order sent')),
      onError:   () => toast.error(t('Failed to send purchase order')),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t('Purchase Orders')}</h1>
        <PermissionGate permission="create-purchasing">
          <Link href="/purchasing/purchase-orders/new" className={buttonVariants()}>
            <Icon name="add_shopping_cart" />{t('New PO')}
          </Link>
        </PermissionGate>
      </div>

      <DataTable
        list={list} query={orders} dates exportName="purchase-orders" placeholder={t('Number or vendor')}
        empty={t('No purchase orders found.')}
        filters={<FilterSelect list={list} name="status" all={t('All statuses')} values={['draft', 'sent', 'partially_received', 'received']} />}
        columns={[
          { label: t('PO #'), sort: 'id', cell: (po) => <span className="font-medium">PO-{po.id}</span> },
          { label: t('Vendor'), sort: 'vendor.name', card: 'subtitle', cell: (po) => po.vendor?.name },
          { label: t('Date'), sort: 'date', cell: (po) => formatDate(po.date) },
          { label: t('Status'), sort: 'status', card: 'badge', cell: (po) => <StatusBadge status={po.status} /> },
          { label: t('Total'), sort: 'total', end: true, cell: (po) => <span className="font-medium">{formatCents(po.total, po.currency)}</span> },
        ]}
        actions={(po) => [
          po.status === 'draft' && hasPermission('edit-purchasing') && { icon: 'send', label: t('Send'), pending: sendMutation.isPending, onSelect: () => handleSend(po.id) },
          pdf({ type: 'purchase_order', source_id: po.id }),
          po.status === 'draft' && hasPermission('delete-purchasing') && { icon: 'delete', label: t('Delete'), danger: true, pending: deleteMutation.isPending, onSelect: () => handleDelete(po.id) },
        ]}
      />
    </div>
  );
}
