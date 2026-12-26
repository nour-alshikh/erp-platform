'use client';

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
import { Input } from '@/components/ui/input';
import { Field, FormPanel, SelectField, apiError, today } from '@/components/forms';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { toast } from 'sonner';
import { FilterSelect, ListFilters, ListPager, SearchBox, Toolbar, matches } from '@/components/lists';
import { useListState } from '@/lib/hooks/useList';
import { ExportButtons } from '@/components/ExportButtons';
import { Icon, type IconName } from '@/components/ui/icon';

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
  const { data: levels }     = useStockLevels();
  const list = useListState('type', 'product_id', 'warehouse_id', 'date_from', 'date_to');
  const movements = useStockMovements(list.filters);
  const [levelSearch, setLevelSearch] = useState('');
  const shownLevels = levels?.filter((l: any) => matches(levelSearch, l.product?.name, l.warehouse?.name));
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

      {mode && (
        <FormPanel title={t(modeInfo[mode].title)} onSubmit={handleSubmit} onCancel={() => setMode(null)}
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
              <Input type="number" min="0" step="0.01" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} required />
            </Field>
          )}
          <Field name="date" label={t('Date')}>
            <Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          </Field>
        </FormPanel>
      )}

      <section className="space-y-2">
        <Toolbar>
          <h2 className="font-semibold me-2">{t('Current stock')}</h2>
          <SearchBox value={levelSearch} onChange={setLevelSearch} placeholder={t('Product or warehouse')} />
          <ExportButtons className="ms-auto" name="stock-levels" />
        </Toolbar>
        <div className="rounded-xl border bg-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Product')}</TableHead>
                <TableHead>{t('Warehouse')}</TableHead>
                <TableHead className="text-end">{t('Quantity')}</TableHead>
                <TableHead className="text-end">{t('Reserved')}</TableHead>
                <TableHead className="text-end">{t('Free')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shownLevels?.length ? shownLevels.map((l: any) => (
                <TableRow key={`${l.product?.id}-${l.warehouse?.id}`}>
                  <TableCell className="font-medium"><bdi>{l.product?.name}</bdi></TableCell>
                  <TableCell>{l.warehouse?.name}</TableCell>
                  <TableCell className="text-end">{formatNumber(l.qty)}</TableCell>
                  <TableCell className="text-end">{l.reserved ? formatNumber(l.reserved) : '—'}</TableCell>
                  <TableCell className="text-end">{formatNumber(l.free)}</TableCell>
                </TableRow>
              )) : (
                <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-6">{levelSearch ? t('Nothing matches the search.') : t('No stock yet.')}</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">{t('Movement history')}</h2>
        <ListFilters list={list} dates exportName="stock-movements" placeholder={t('Product name or SKU')}>
          <FilterSelect list={list} name="type" all={t('All types')} values={['in', 'out', 'transfer']} />
          <FilterSelect list={list} name="product_id" all={t('All products')}
            options={(products ?? []).map((p: { id: number; name: string }) => ({ value: p.id, label: p.name }))} />
          <FilterSelect list={list} name="warehouse_id" all={t('All warehouses')}
            options={(warehouses ?? []).map((w: { id: number; name: string }) => ({ value: w.id, label: w.name }))} />
        </ListFilters>
        <div className="rounded-xl border bg-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Date')}</TableHead>
                <TableHead>{t('Type')}</TableHead>
                <TableHead>{t('Product')}</TableHead>
                <TableHead>{t('Warehouse')}</TableHead>
                <TableHead className="text-end">{t('Qty')}</TableHead>
                <TableHead className="text-end">{t('Cost / unit')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {movements.isLoading ? (
                <TableRow><TableCell colSpan={6} className="text-muted-foreground">{t('Loading…')}</TableCell></TableRow>
              ) : movements.data?.data.length ? movements.data.data.map((m: any) => (
                <TableRow key={m.id}>
                  <TableCell>{formatDate(m.date)}</TableCell>
                  <TableCell><Badge><Icon name={typeIcon[m.type] ?? 'inventory'} />{term(m.type)}</Badge></TableCell>
                  <TableCell className="font-medium"><bdi>{m.product?.name}</bdi></TableCell>
                  <TableCell>{m.warehouse?.name}</TableCell>
                  <TableCell className="text-end">{formatNumber(m.qty)}</TableCell>
                  <TableCell className="text-end">{formatCents(m.cost_per_unit ?? 0)}</TableCell>
                </TableRow>
              )) : (
                <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-6">{list.filtered ? t('Nothing matches the filters.') : t('No movements yet.')}</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </div>
        <ListPager list={list} query={movements} />
      </section>
    </div>
  );
}
