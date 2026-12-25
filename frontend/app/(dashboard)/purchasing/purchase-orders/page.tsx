'use client';

import Link from 'next/link';
import { usePurchaseOrders, useDeletePurchaseOrder, useSendPurchaseOrder } from '@/lib/hooks/usePurchasing';
import { formatCents } from '@/lib/utils/money';
import { t, term } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { PdfButton } from '@/components/PdfButton';
import { Button, buttonVariants } from '@/components/ui/button';
import { PermissionGate } from '@/components/layout/PermissionGate';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { toast } from 'sonner';
import { FilterSelect, ListFilters, ListPager } from '@/components/lists';
import { useListState } from '@/lib/hooks/useList';

const statusVariant: Record<string, 'default' | 'secondary' | 'destructive'> = {
  draft:               'secondary',
  sent:                'default',
  partially_received:  'default',
  received:            'secondary',
};

export default function PurchaseOrdersPage() {
  const list = useListState('status', 'date_from', 'date_to');
  const orders = usePurchaseOrders(list.filters);
  const deleteMutation = useDeletePurchaseOrder();
  const sendMutation   = useSendPurchaseOrder();

  function handleDelete(id: number) {
    if (!confirm(t('Delete this purchase order?'))) return;
    deleteMutation.mutate(id, {
      onSuccess: () => toast.success(t('Purchase order deleted')),
      onError:   () => toast.error(t('Failed to delete purchase order')),
    });
  }

  function handleSend(id: number) {
    sendMutation.mutate(id, {
      onSuccess: () => toast.success(t('Purchase order sent')),
      onError:   () => toast.error(t('Failed to send purchase order')),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t('Purchase Orders')}</h1>
        <PermissionGate permission="create-purchasing">
          <Link href="/purchasing/purchase-orders/new" className={buttonVariants({ size: 'sm' })}>
            {t('New PO')}
          </Link>
        </PermissionGate>
      </div>

      <ListFilters list={list} dates exportName="purchase-orders" placeholder={t('Number or vendor')}>
        <FilterSelect list={list} name="status" all={t('All statuses')} values={['draft', 'sent', 'partially_received', 'received']} />
      </ListFilters>

      {orders.isLoading ? (
        <p className="text-muted-foreground">{t('Loading…')}</p>
      ) : (
        <div className="border rounded-lg overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('PO #')}</TableHead>
                <TableHead>{t('Vendor')}</TableHead>
                <TableHead>{t('Date')}</TableHead>
                <TableHead>{t('Status')}</TableHead>
                <TableHead className="text-end">{t('Total')}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {orders.data?.data.length ? (
                orders.data.data.map((po: any) => (
                  <TableRow key={po.id}>
                    <TableCell className="font-medium">PO-{po.id}</TableCell>
                    <TableCell>{po.vendor?.name ?? '—'}</TableCell>
                    <TableCell>{formatDate(po.date)}</TableCell>
                    <TableCell>
                      <Badge variant={statusVariant[po.status] ?? 'secondary'}>
                        {term(po.status)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-end">{formatCents(po.total, po.currency)}</TableCell>
                    <TableCell className="text-end space-x-2">
                      <PdfButton size="sm" variant="ghost" document={{ type: 'purchase_order', source_id: po.id }} />
                      {po.status === 'draft' && (
                        <>
                          <PermissionGate permission="edit-purchasing">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleSend(po.id)}
                              disabled={sendMutation.isPending}
                            >
                              {t('Send')}
                            </Button>
                          </PermissionGate>
                          <PermissionGate permission="delete-purchasing">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-destructive hover:text-destructive"
                              onClick={() => handleDelete(po.id)}
                              disabled={deleteMutation.isPending}
                            >
                              {t('Delete')}
                            </Button>
                          </PermissionGate>
                        </>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                    {list.filtered ? t('Nothing matches the filters.') : t('No purchase orders found.')}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}
      <ListPager list={list} query={orders} />
    </div>
  );
}
