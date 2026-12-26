'use client';

import { FormDialog } from '@/components/ui/dialog';
import { Presence } from '@/components/ui/presence';
import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { confirm, type Question } from '@/components/ui/confirm';
import { toast } from 'sonner';
import type { ManufacturingOrder, ManufacturingOrderLine } from '@/lib/api/manufacturing';
import { useCancelOrder, useFinishOrder, useManufacturingOrder, useUndoOrder } from '@/lib/hooks/useManufacturing';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { t } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { formatCents, formatNumber, toCents } from '@/lib/utils/money';
import { OrderForm } from '@/components/manufacturing/OrderForm';
import { StatusBadge } from '@/components/ui/status-badge';
import { Field, apiError, today } from '@/components/forms';
import { Button } from '@/components/ui/button';
import { DateField } from '@/components/ui/date-field';
import { MoneyInput } from '@/components/CurrencyFields';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Icon } from '@/components/ui/icon';
import { Card } from '@/components/ui/card';
import { StatCard } from '@/components/ui/stat-card';
import { DetailList } from '@/components/ui/detail-list';
import { Notice } from '@/components/ui/notice';
import { DetailsSkeleton, PageSkeleton, TableSkeleton } from '@/components/ui/skeletons';

export default function ManufacturingOrderPage() {
  const id = Number(useParams<{ id: string }>().id);
  const { data: order, isLoading } = useManufacturingOrder(id);
  const { hasPermission } = usePermissions();
  const cancel = useCancelOrder();
  const undo = useUndoOrder();
  const [form, setForm] = useState<'edit' | 'finish' | null>(null);

  if (isLoading) return (
    <PageSkeleton back badge actions={['w-32', 'w-20', 'w-28']} className="max-w-4xl">
      <Card><DetailsSkeleton count={7} /></Card>
      <TableSkeleton cols="tnn" rows={4} />
    </PageSkeleton>
  );
  if (!order) return <p className="text-destructive">{t('Manufacturing order not found.')}</p>;

  const planned = order.status === 'planned';
  const lines = order.lines ?? [];
  const isMissing = (l: ManufacturingOrderLine) => planned && l.qty > (l.available ?? 0);
  const isHeld = (l: ManufacturingOrderLine) => planned && (l.on_hand ?? 0) > (l.available ?? 0);
  const act = async (mutation: typeof cancel, question: Question) => {
    if (await confirm(question)) mutation.mutate(id, { onError: (err) => toast.error(apiError(err)) });
  };

  const details: [string, React.ReactNode][] = [
    [t('Product'), <bdi key="product">{order.product.name}</bdi>],
    [t('Planned quantity'), `${formatNumber(order.qty)} ${order.product.unit_of_measure}`],
    [t('Warehouse'), <bdi key="warehouse">{order.warehouse.name}</bdi>],
    [t('Planned for'), formatDate(order.date)],
    [t('Done on'), order.done_on && formatDate(order.done_on)],
    [t('Quantity made'), order.produced_qty && `${formatNumber(order.produced_qty)} ${order.product.unit_of_measure}`],
    [t('Planned work and running costs'), planned && order.labour_cost > 0 && formatCents(order.labour_cost)],
    [t('Materials reserved'), planned && (order.reserve_materials ? t('Yes') : t('No'))],
    [t('Notes'), order.notes && <bdi key="notes">{order.notes}</bdi>],
  ];

  return (
    <div className="max-w-4xl space-y-6">
      <Link href="/manufacturing/orders" className="text-sm text-muted-foreground hover:underline">{t('Back to manufacturing orders')}</Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold">{order.number} · <bdi>{order.product.name}</bdi></h1>
          <StatusBadge status={order.status} />
        </div>
        <div className="flex flex-wrap gap-2">
          {planned && hasPermission('edit-inventory') && (
            <>
              <Button variant="danger" pending={cancel.isPending} onClick={() => act(cancel, { title: t('Cancel {number}?', { number: order.number }), text: t('This cannot be undone.'), action: t('Cancel the order'), icon: 'block', danger: true })}><Icon name="block" />{t('Cancel the order')}</Button>
              <Button variant="outline" onClick={() => setForm('edit')}><Icon name="edit" />{t('Edit')}</Button>
            </>
          )}
          {planned && hasPermission('manage-stock') && <Button onClick={() => setForm('finish')}><Icon name="inventory" />{t('It is made')}</Button>}
          {order.status === 'done' && hasPermission('manage-stock') && (
            <Button variant="outline" pending={undo.isPending} onClick={() => act(undo, { title: t('Undo {number}?', { number: order.number }), text: t('The product leaves stock and the materials return.'), action: t('Undo'), icon: 'undo', danger: true })}><Icon name="undo" />{t('Undo')}</Button>
          )}
        </div>
      </div>

      <Presence>{form === 'edit' && <OrderForm order={order} onClose={() => setForm(null)} />}</Presence>
      <Presence>{form === 'finish' && <FinishForm order={order} onClose={() => setForm(null)} />}</Presence>

      {lines.some(isMissing) && (
        <Notice tone="destructive">
          {t('Some materials are not enough in {warehouse}. Buy them, make them or transfer them before you finish.', { warehouse: order.warehouse.name })}
        </Notice>
      )}

      {order.total_cost !== null && order.unit_cost !== null && order.material_cost !== null && (
        <div className="grid gap-4 min-[26rem]:grid-cols-2 lg:grid-cols-4">
          <StatCard label={t('Materials')} value={formatCents(order.material_cost)} icon="inventory" tone="teal" />
          <StatCard label={t('Work and running costs')} value={formatCents(order.labour_cost)} icon="precision_manufacturing" tone="orange" />
          <StatCard label={t('Total cost')} value={formatCents(order.total_cost)} icon="calculate" tone="indigo" />
          <StatCard label={t('Unit cost')} value={formatCents(order.unit_cost)} icon="sell" tone="blue" />
        </div>
      )}

      <Card><DetailList items={details} /></Card>

      <div className="rounded-xl border bg-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('Material')}</TableHead>
              <TableHead className="text-end">{t('Needed')}</TableHead>
              {planned && <TableHead className="text-end">{t('Free for this order')}</TableHead>}
              {order.status === 'done' && <><TableHead className="text-end">{t('Used')}</TableHead><TableHead className="text-end">{t('Cost')}</TableHead></>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {lines.map((l) => (
              <TableRow key={l.id}>
                <TableCell className="font-medium"><bdi>{l.product.name}</bdi></TableCell>
                <TableCell className="text-end">{formatNumber(l.qty)}</TableCell>
                {planned && (
                  <TableCell className={`text-end ${isMissing(l) ? 'font-medium text-destructive' : ''}`}>
                    {formatNumber(l.available ?? 0)}{isMissing(l) && <> · {t('Missing: {count}', { count: formatNumber(l.qty - (l.available ?? 0)) })}</>}
                    {isHeld(l) && <span className="block text-xs font-normal text-muted-foreground">{t('In the warehouse: {count}. The rest is reserved for other orders.', { count: formatNumber(l.on_hand ?? 0) })}</span>}
                  </TableCell>
                )}
                {order.status === 'done' && <><TableCell className="text-end">{formatNumber(l.used_qty ?? 0)}</TableCell><TableCell className="text-end">{formatCents(l.cost ?? 0)}</TableCell></>}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {order.journal_entry_id && hasPermission('view-accounting') && (
        <Link className="font-medium text-brand underline-offset-4 hover:underline text-sm" href={`/accounting/journal-entries/${order.journal_entry_id}`}>{t('Journal entry')}</Link>
      )}
    </div>
  );
}

/** What really happened: how many came out, and how much of each material went in. */
function FinishForm({ order, onClose }: { order: ManufacturingOrder; onClose: () => void }) {
  const finish = useFinishOrder();
  const [date, setDate] = useState(today());
  const [made, setMade] = useState(String(order.qty));
  const [labour, setLabour] = useState(order.labour_cost ? String(order.labour_cost / 100) : '');
  const [used, setUsed] = useState<Record<number, string>>(() => Object.fromEntries((order.lines ?? []).map((l) => [l.id, String(l.qty)])));

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    finish.mutate({
      id: order.id,
      data: {
        date, produced_qty: Number(made), labour_cost: labour ? toCents(labour) : 0,
        lines: (order.lines ?? []).map((l) => ({ id: l.id, used_qty: Number(used[l.id]) })),
      },
    }, {
      onSuccess: (saved) => { toast.success(t('{count} × {name} added to stock', { count: formatNumber(saved.produced_qty ?? 0), name: saved.product.name })); onClose(); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <FormDialog title={t('What was made')} onSubmit={handleSubmit} onCancel={onClose} pending={finish.isPending}>
      <Field name="produced_qty" label={t('Quantity made')} required hint={t('Only the good ones. The cost of what was spoiled is shared among them.')}>
        <Input type="number" min="1" step="1" value={made} onChange={(e) => setMade(e.target.value)} required />
      </Field>
      <Field name="date" label={t('Date')} required><DateField max={today()} value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
      <fieldset className="sm:col-span-2 space-y-2">
        <legend className="mb-1 text-sm font-medium">{t('Materials really used')}</legend>
        {order.lines?.map((l) => (
          <label key={l.id} className="flex items-center gap-3 text-sm">
            <span className="min-w-0 flex-1"><bdi>{l.product.name}</bdi> <span className="text-muted-foreground">· {t('Free for this order: {count}', { count: formatNumber(l.available ?? 0) })}</span></span>
            <Input type="number" min="0" step="1" className="w-28" value={used[l.id]} onChange={(e) => setUsed({ ...used, [l.id]: e.target.value })} required />
          </label>
        ))}
      </fieldset>
      <Field name="labour_cost" label={t('Work and running costs')} className="sm:col-span-2" hint={t('Moved from the expenses, where wages and power are recorded, to the cost of the product')}>
        <MoneyInput min="0" value={labour} onChange={(e) => setLabour(e.target.value)} />
      </Field>
    </FormDialog>
  );
}
