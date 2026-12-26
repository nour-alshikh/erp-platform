'use client';

import { Presence } from '@/components/ui/presence';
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
import { FilterSelect } from '@/components/lists';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { DataTable } from '@/components/DataTable';

export default function ManufacturingOrdersPage() {
  const list = useListState('status', 'warehouse_id', 'date_from', 'date_to');
  const orders = useManufacturingOrders(list.filters);
  const { data: warehouses = [] } = useWarehouses() as { data?: { id: number; name: string }[] };
  const { hasPermission } = usePermissions();
  const router = useRouter();
  // Opened from a bill of materials, to make its product.
  const make = useSearchParams().get('make') ?? undefined;
  const [adding, setAdding] = useState(!!make);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t('Manufacturing Orders')}</h1>
        {hasPermission('create-inventory') && !adding && <Button onClick={() => setAdding(true)}><Icon name="add_task" />{t('New Manufacturing Order')}</Button>}
      </div>
      <Presence>{adding && hasPermission('create-inventory') && (
        <OrderForm productId={make} onClose={() => setAdding(false)} onSaved={(order) => router.push(`/manufacturing/orders/${order.id}`)} />
      )}</Presence>

      <DataTable
        list={list} query={orders} dates exportName="manufacturing-orders" placeholder={t('Number or product')}
        empty={t('No manufacturing orders yet. Write a bill of materials first, then make its product.')}
        filters={<>
          <FilterSelect list={list} name="status" all={t('All statuses')} values={['planned', 'done', 'cancelled']} />
          {warehouses.length > 1 && <FilterSelect list={list} name="warehouse_id" all={t('All warehouses')} options={warehouses.map((w) => ({ value: w.id, label: w.name }))} />}
        </>}
        columns={[
          { label: t('Number'), sort: 'number', cell: (o) => <Link href={`/manufacturing/orders/${o.id}`} className="font-medium text-brand underline-offset-4 hover:underline">{o.number}</Link> },
          { label: t('Product'), sort: 'product.name', card: 'subtitle', cell: (o) => <bdi className="font-medium">{o.product.name}</bdi> },
          { label: t('Warehouse'), sort: 'warehouse.name', cell: (o) => <bdi>{o.warehouse.name}</bdi> },
          { label: t('Date'), sort: 'date', cell: (o) => formatDate(o.done_on ?? o.date) },
          { label: t('Status'), sort: 'status', card: 'badge', cell: (o) => <StatusBadge status={o.status} /> },
          { label: t('Quantity'), sort: 'qty', end: true, cell: (o) => formatNumber(o.produced_qty ?? o.qty) },
          { label: t('Unit cost'), end: true, cell: (o) => (o.unit_cost === null ? null : formatCents(o.unit_cost)) },
          { label: t('Total cost'), sort: 'total_cost', end: true, cell: (o) => o.total_cost !== null && <span className="font-medium">{formatCents(o.total_cost)}</span> },
        ]}
        actions={(o) => [{ icon: 'visibility', label: t('View'), href: `/manufacturing/orders/${o.id}` }]}
      />
    </div>
  );
}
