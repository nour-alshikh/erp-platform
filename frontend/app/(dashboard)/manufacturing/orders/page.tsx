'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useWarehouses } from '@/lib/hooks/useInventory';
import { useListState } from '@/lib/hooks/useList';
import { useManufacturingOrders } from '@/lib/hooks/useManufacturing';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { t } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { formatCents, formatNumber } from '@/lib/utils/money';
import { OrderForm } from '@/components/manufacturing/OrderForm';
import { StatusBadge } from '@/components/ui/status-badge';
import { FilterSelect, ListFilters, ListPager } from '@/components/lists';
import { Button } from '@/components/ui/button';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableEmpty } from '@/components/ui/table';
import { Icon } from '@/components/ui/icon';

export default function ManufacturingOrdersPage() {
  const list = useListState('status', 'warehouse_id', 'date_from', 'date_to');
  const orders = useManufacturingOrders(list.filters);
  const { data: warehouses = [] } = useWarehouses() as { data?: { id: number; name: string }[] };
  const { hasPermission } = usePermissions();
  const router = useRouter();
  // Opened from a bill of materials, to make its product.
  const make = useSearchParams().get('make') ?? undefined;
  const [adding, setAdding] = useState(!!make);
  const rows = orders.data?.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t('Manufacturing Orders')}</h1>
        {hasPermission('create-inventory') && !adding && <Button onClick={() => setAdding(true)}><Icon name="add_task" />{t('New Manufacturing Order')}</Button>}
      </div>
      {adding && hasPermission('create-inventory') && (
        <OrderForm productId={make} onClose={() => setAdding(false)} onSaved={(order) => router.push(`/manufacturing/orders/${order.id}`)} />
      )}

      <ListFilters list={list} dates exportName="manufacturing-orders" placeholder={t('Number or product')}>
        <FilterSelect list={list} name="status" all={t('All statuses')} values={['planned', 'done', 'cancelled']} />
        {warehouses.length > 1 && <FilterSelect list={list} name="warehouse_id" all={t('All warehouses')} options={warehouses.map((w) => ({ value: w.id, label: w.name }))} />}
      </ListFilters>

      {orders.isLoading ? (
        <TableSkeleton />
      ) : (
        <div className="rounded-xl border bg-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Number')}</TableHead>
                <TableHead>{t('Product')}</TableHead>
                <TableHead>{t('Warehouse')}</TableHead>
                <TableHead>{t('Date')}</TableHead>
                <TableHead>{t('Status')}</TableHead>
                <TableHead className="text-end">{t('Quantity')}</TableHead>
                <TableHead className="text-end">{t('Unit cost')}</TableHead>
                <TableHead className="text-end">{t('Total cost')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows?.length ? rows.map((o) => (
                <TableRow key={o.id}>
                  <TableCell className="font-mono text-sm"><Link href={`/manufacturing/orders/${o.id}`} className="font-medium text-brand underline-offset-4 hover:underline">{o.number}</Link></TableCell>
                  <TableCell className="font-medium"><bdi>{o.product.name}</bdi></TableCell>
                  <TableCell><bdi>{o.warehouse.name}</bdi></TableCell>
                  <TableCell>{formatDate(o.done_on ?? o.date)}</TableCell>
                  <TableCell><StatusBadge status={o.status} /></TableCell>
                  <TableCell className="text-end">{formatNumber(o.produced_qty ?? o.qty)}</TableCell>
                  <TableCell className="text-end">{o.unit_cost === null ? '—' : formatCents(o.unit_cost)}</TableCell>
                  <TableCell className="text-end font-medium">{o.total_cost === null ? '—' : formatCents(o.total_cost)}</TableCell>
                </TableRow>
              )) : (
                <TableEmpty colSpan={8}>
                    {list.filtered ? t('Nothing matches the filters.') : t('No manufacturing orders yet. Write a bill of materials first, then make its product.')}
                  </TableEmpty>
              )}
            </TableBody>
          </Table>
        </div>
      )}
      <ListPager list={list} query={orders} />
    </div>
  );
}
