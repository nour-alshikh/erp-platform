'use client';

import { useOrders, useConvertOrder } from '@/lib/hooks/useSales';
import { formatCents } from '@/lib/utils/money';
import { t, term } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { Button } from '@/components/ui/button';
import { PermissionGate } from '@/components/layout/PermissionGate';
import { Badge } from '@/components/ui/badge';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { apiError } from '@/components/forms';
import { toast } from 'sonner';
import { FilterSelect, ListFilters, ListPager } from '@/components/lists';
import { useListState } from '@/lib/hooks/useList';

const statusVariant: Record<string, 'default' | 'secondary' | 'outline'> = {
  confirmed: 'default',
  invoiced:  'secondary',
  draft:     'outline',
};

export default function SalesOrdersPage() {
  const list = useListState('status', 'date_from', 'date_to');
  const orders = useOrders(list.filters);
  const convertMutation = useConvertOrder();

  function handleConvert(id: number) {
    if (!confirm(t('Create an invoice from this sales order?'))) return;
    convertMutation.mutate(id, {
      onSuccess: () => toast.success(t('Invoice created')),
      onError: (e: any) => toast.error(apiError(e, t('Failed'))),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t('Sales Orders')}</h1>
      </div>

      <ListFilters list={list} dates exportName="sales-orders" placeholder={t('Number or customer')}>
        <FilterSelect list={list} name="status" all={t('All statuses')} values={['confirmed', 'invoiced']} />
      </ListFilters>

      {orders.isLoading ? (
        <p className="text-muted-foreground">{t('Loading…')}</p>
      ) : (
        <div className="border rounded-lg overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>#</TableHead>
                <TableHead>{t('Customer')}</TableHead>
                <TableHead>{t('Date')}</TableHead>
                <TableHead>{t('Status')}</TableHead>
                <TableHead className="text-end">{t('Total')}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {orders.data?.data.length ? orders.data.data.map((o: any) => (
                <TableRow key={o.id}>
                  <TableCell className="font-mono text-sm">SO-{o.id}</TableCell>
                  <TableCell className="font-medium">{o.customer?.name ?? '—'}</TableCell>
                  <TableCell className="text-sm">{formatDate(o.date)}</TableCell>
                  <TableCell>
                    <Badge variant={statusVariant[o.status] ?? 'secondary'}>{term(o.status)}</Badge>
                  </TableCell>
                  <TableCell className="text-end font-semibold">{formatCents(o.total, o.currency)}</TableCell>
                  <TableCell>
                    {!o.invoice_id && o.status !== 'invoiced' && (
                      <PermissionGate permission="manage-invoices">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleConvert(o.id)}
                          disabled={convertMutation.isPending}
                        >
                          {t('→ Invoice')}
                        </Button>
                      </PermissionGate>
                    )}
                  </TableCell>
                </TableRow>
              )) : (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                    {list.filtered ? t('Nothing matches the filters.') : t('No sales orders yet. Convert a quotation to create one.')}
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
