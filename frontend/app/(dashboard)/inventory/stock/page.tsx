'use client';

import { FormDialog } from '@/components/ui/dialog';
import { Presence } from '@/components/ui/presence';
import { useState } from 'react';
import {
  useProductOptions, useWarehouses, useStockLevels, useStockMovements,
  useStockIn, useStockOut, useTransfer,
} from '@/lib/hooks/useInventory';
import { formatCents, toCents, formatNumber } from '@/lib/utils/money';
import { msg, t, term } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { Button } from '@/components/ui/button';
import { PermissionGate } from '@/components/layout/PermissionGate';
import { Badge } from '@/components/ui/badge';
import { DateField } from '@/components/ui/date-field';
import { MoneyInput } from '@/components/CurrencyFields';
import { Input } from '@/components/ui/input';
import { Field, SelectField, apiError, today } from '@/components/forms';
import { toast } from 'sonner';
import { FilterSelect } from '@/components/lists';
import { useListState } from '@/lib/hooks/useList';
import { Icon, type IconName } from '@/components/ui/icon';
import { DataTable, LocalTable } from '@/components/DataTable';

type Mode = 'in' | 'out' | 'transfer' | null;

const modeInfo: Record<Exclude<Mode, null>, { title: string; help: string; button: string }> = {
  in: {
    title: msg('Stock In (opening stock / adjustment)'),
    help: msg('Use this for stock you already had when you started using the system, or for stock found during a count. For goods bought from a vendor, use Purchasing → Goods Received instead.'),
    button: msg('Add Stock'),
  },
  out: {
    title: msg('Stock Out (damage / loss / internal use)'),
    help: msg('Removes stock that left without a sale — broken, expired, lost, or used internally. Its cost is recorded as an expense. Sales remove stock automatically; do not use this for sales.'),
    button: msg('Remove Stock'),
  },
  transfer: {
    title: msg('Transfer between warehouses'),
    help: msg('Moves stock from one warehouse to another. The total value does not change.'),
    button: msg('Transfer'),
  },
};

/** The kind of a movement is not a status, so its icon tells the kinds apart, not its colour. */
const typeIcon: Record<string, IconName> = { in: 'move_to_inbox', out: 'outbox', transfer: 'swap_horiz' };

/* eslint-disable @typescript-eslint/no-explicit-any */
export default function StockPage() {
  const { data: products }   = useProductOptions();
  const { data: warehouses } = useWarehouses();
  const { data: levels, isLoading: levelsLoading } = useStockLevels();
  const list = useListState('type', 'product_id', 'warehouse_id', 'date_from', 'date_to');
  const movements = useStockMovements(list.filters);
  const stockIn  = useStockIn();
  const stockOut = useStockOut();
  const transfer = useTransfer();

  const [mode, setMode] = useState<Mode>(null);
  const empty = { product_id: '', warehouse_id: '', to_warehouse_id: '', qty: '', cost: '', date: today() };
  const [form, setForm] = useState(empty);

  function open(m: Exclude<Mode, null>) { setMode(m); setForm(empty); }

  function onProduct(id: string) {
    const p = products?.find((x: any) => String(x.id) === id);
    setForm({ ...form, product_id: id, cost: p && !form.cost ? String(p.cost_price / 100) : form.cost });
  }

  const pending = stockIn.isPending || stockOut.isPending || transfer.isPending;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const base = { product_id: Number(form.product_id), qty: Number(form.qty), date: form.date };
    const done = { onSuccess: () => { toast.success(t('Stock updated')); setMode(null); }, onError: (err: unknown) => toast.error(apiError(err)) };
    if (mode === 'in') stockIn.mutate({ ...base, warehouse_id: Number(form.warehouse_id), cost_per_unit: toCents(form.cost || '0') }, done);
    if (mode === 'out') stockOut.mutate({ ...base, warehouse_id: Number(form.warehouse_id) }, done);
    if (mode === 'transfer') transfer.mutate({ ...base, from_warehouse_id: Number(form.warehouse_id), to_warehouse_id: Number(form.to_warehouse_id) }, done);
  }

  const level = levels?.find(
    (l: any) => String(l.product?.id) === form.product_id && String(l.warehouse?.id) === form.warehouse_id,
  );
  // Broken or lost goods may be reserved ones, so only a transfer is limited to the free ones.
  const available = (mode === 'transfer' ? level?.free : level?.qty) ?? 0;
  const availableHint = level?.reserved
    ? t('Available here: {available}. Reserved for manufacturing: {reserved}', { available: formatNumber(available), reserved: formatNumber(level.reserved) })
    : t('Available here: {available}', { available: formatNumber(available) });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h1 className="text-2xl font-bold">{t('Stock Movements')}</h1>
        <div className="flex gap-2 flex-wrap">
          <PermissionGate permission="manage-stock">
            <Button onClick={() => open('in')}><Icon name="move_to_inbox" />{t('Stock In')}</Button>
          </PermissionGate>
          <PermissionGate permission="manage-stock">
            <Button variant="outline" onClick={() => open('out')}><Icon name="outbox" />{t('Stock Out')}</Button>
          </PermissionGate>
          <PermissionGate permission="manage-stock">
            <Button variant="outline" onClick={() => open('transfer')}><Icon name="swap_horiz" />{t('Transfer')}</Button>
          </PermissionGate>
        </div>
      </div>

      <Presence>{mode && (
        <FormDialog title={t(modeInfo[mode].title)} onSubmit={handleSubmit} onCancel={() => setMode(null)}
          submitLabel={t(modeInfo[mode].button)} pending={pending}>
          <p className="sm:col-span-2 text-sm text-muted-foreground -mt-2">{t(modeInfo[mode].help)}</p>
          <Field name="product_id" label={t('Product')} required>
            <SelectField value={form.product_id} onChange={(e) => onProduct(e.target.value)} required>
              <option value="">{t('Select product…')}</option>
              {products?.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </SelectField>
          </Field>
          <Field name="warehouse_id" label={mode === 'transfer' ? t('From warehouse') : t('Warehouse')} required
            hint={mode !== 'in' && form.product_id && form.warehouse_id ? availableHint : undefined}>
            <SelectField value={form.warehouse_id} onChange={(e) => setForm({ ...form, warehouse_id: e.target.value })} required>
              <option value="">{t('Select warehouse…')}</option>
              {warehouses?.map((w: any) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </SelectField>
          </Field>
          {mode === 'transfer' && (
            <Field name="to_warehouse_id" label={t('To warehouse')} required>
              <SelectField value={form.to_warehouse_id} onChange={(e) => setForm({ ...form, to_warehouse_id: e.target.value })} required>
                <option value="">{t('Select warehouse…')}</option>
                {warehouses?.filter((w: any) => String(w.id) !== form.warehouse_id)
                  .map((w: any) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </SelectField>
            </Field>
          )}
          <Field name="qty" label={t('Quantity')} required>
            <Input type="number" min="1" value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} required />
          </Field>
          {mode === 'in' && (
            <Field name="cost_per_unit" label={t('Cost per unit')} required hint={t('What one unit cost you — this sets the stock value')}>
              <MoneyInput min="0" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} required />
            </Field>
          )}
          <Field name="date" label={t('Date')}>
            <DateField value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          </Field>
        </FormDialog>
      )}</Presence>

      <section className="space-y-2">
        <h2 className="font-semibold">{t('Current stock')}</h2>
        <LocalTable
          rows={levels?.map((l: any) => ({ ...l, id: `${l.product?.id}-${l.warehouse?.id}` }))} loading={levelsLoading}
          exportName="stock-levels" placeholder={t('Product or warehouse')} empty={t('No stock yet.')}
          columns={[
            { label: t('Product'), value: (l: any) => l.product?.name, cell: (l) => <bdi className="font-medium">{l.product?.name}</bdi> },
            { label: t('Warehouse'), value: (l) => l.warehouse?.name, card: 'subtitle', cell: (l) => l.warehouse?.name },
            { label: t('Quantity'), value: (l) => l.qty, end: true, cell: (l) => formatNumber(l.qty) },
            { label: t('Reserved'), value: (l) => l.reserved, end: true, cell: (l) => (l.reserved ? formatNumber(l.reserved) : null) },
            { label: t('Free'), value: (l) => l.free, end: true, cell: (l) => formatNumber(l.free) },
          ]}
        />
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">{t('Movement history')}</h2>
        <DataTable
          list={list} query={movements} dates exportName="stock-movements" placeholder={t('Product name or SKU')}
          empty={t('No movements yet.')}
          filters={<>
            <FilterSelect list={list} name="type" all={t('All types')} values={['in', 'out', 'transfer']} />
            <FilterSelect list={list} name="product_id" all={t('All products')}
              options={(products ?? []).map((p: { id: number; name: string }) => ({ value: p.id, label: p.name }))} />
            <FilterSelect list={list} name="warehouse_id" all={t('All warehouses')}
              options={(warehouses ?? []).map((w: { id: number; name: string }) => ({ value: w.id, label: w.name }))} />
          </>}
          columns={[
            { label: t('Date'), sort: 'date', cell: (m) => formatDate(m.date) },
            { label: t('Type'), sort: 'type', card: 'badge', cell: (m) => <Badge><Icon name={typeIcon[m.type] ?? 'inventory'} />{term(m.type)}</Badge> },
            { label: t('Product'), sort: 'product.name', card: 'title', cell: (m) => <bdi className="font-medium">{m.product?.name}</bdi> },
            { label: t('Warehouse'), sort: 'warehouse.name', card: 'subtitle', cell: (m) => m.warehouse?.name },
            { label: t('Qty'), sort: 'qty', end: true, cell: (m) => formatNumber(m.qty) },
            { label: t('Cost / unit'), sort: 'cost_per_unit', end: true, cell: (m) => formatCents(m.cost_per_unit ?? 0) },
          ]}
        />
      </section>
    </div>
  );
}
