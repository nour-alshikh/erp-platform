'use client';

import { useState } from 'react';
import {
  useProducts, useWarehouses, useStockLevels, useStockMovements,
  useStockIn, useStockOut, useTransfer,
} from '@/lib/hooks/useInventory';
import { formatCents, toCents } from '@/lib/utils/money';
import { Button } from '@/components/ui/button';
import { PermissionGate } from '@/components/layout/PermissionGate';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Field, FormPanel, NativeSelect, apiError, today } from '@/components/forms';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { toast } from 'sonner';

type Mode = 'in' | 'out' | 'transfer' | null;

const modeInfo: Record<Exclude<Mode, null>, { title: string; help: string; button: string }> = {
  in: {
    title: 'Stock In (opening stock / adjustment)',
    help: 'Use this for stock you already had when you started using the system, or for stock found during a count. '
      + 'For goods bought from a vendor, use Purchasing → Goods Received instead.',
    button: 'Add Stock',
  },
  out: {
    title: 'Stock Out (damage / loss / internal use)',
    help: 'Removes stock that left without a sale — broken, expired, lost, or used internally. '
      + 'Its cost is recorded as an expense. Sales remove stock automatically; do not use this for sales.',
    button: 'Remove Stock',
  },
  transfer: {
    title: 'Transfer between warehouses',
    help: 'Moves stock from one warehouse to another. The total value does not change.',
    button: 'Transfer',
  },
};

const typeVariant: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  in: 'default', out: 'destructive', transfer: 'secondary',
};

/* eslint-disable @typescript-eslint/no-explicit-any */
export default function StockPage() {
  const { data: products }   = useProducts();
  const { data: warehouses } = useWarehouses();
  const { data: levels }     = useStockLevels();
  const { data: movements, isLoading } = useStockMovements();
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
    const done = { onSuccess: () => { toast.success('Stock updated'); setMode(null); }, onError: (err: unknown) => toast.error(apiError(err)) };
    if (mode === 'in') stockIn.mutate({ ...base, warehouse_id: Number(form.warehouse_id), cost_per_unit: toCents(form.cost || '0') }, done);
    if (mode === 'out') stockOut.mutate({ ...base, warehouse_id: Number(form.warehouse_id) }, done);
    if (mode === 'transfer') transfer.mutate({ ...base, from_warehouse_id: Number(form.warehouse_id), to_warehouse_id: Number(form.to_warehouse_id) }, done);
  }

  const available = levels?.find(
    (l: any) => String(l.product?.id) === form.product_id && String(l.warehouse?.id) === form.warehouse_id,
  )?.qty;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h1 className="text-2xl font-bold">Stock Movements</h1>
        <div className="flex gap-2 flex-wrap">
          <PermissionGate permission="manage-stock">
            <Button onClick={() => open('in')}>+ Stock In</Button>
          </PermissionGate>
          <PermissionGate permission="manage-stock">
            <Button variant="outline" onClick={() => open('out')}>− Stock Out</Button>
          </PermissionGate>
          <PermissionGate permission="manage-stock">
            <Button variant="outline" onClick={() => open('transfer')}>⇄ Transfer</Button>
          </PermissionGate>
        </div>
      </div>

      {mode && (
        <FormPanel title={modeInfo[mode].title} onSubmit={handleSubmit} onCancel={() => setMode(null)}
          submitLabel={modeInfo[mode].button} pending={pending}>
          <p className="sm:col-span-2 text-sm text-muted-foreground -mt-2">{modeInfo[mode].help}</p>
          <Field label="Product" required>
            <NativeSelect value={form.product_id} onChange={(e) => onProduct(e.target.value)} required>
              <option value="">Select product…</option>
              {products?.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </NativeSelect>
          </Field>
          <Field label={mode === 'transfer' ? 'From warehouse' : 'Warehouse'} required
            hint={mode !== 'in' && form.product_id && form.warehouse_id ? `Available here: ${available ?? 0}` : undefined}>
            <NativeSelect value={form.warehouse_id} onChange={(e) => setForm({ ...form, warehouse_id: e.target.value })} required>
              <option value="">Select warehouse…</option>
              {warehouses?.map((w: any) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </NativeSelect>
          </Field>
          {mode === 'transfer' && (
            <Field label="To warehouse" required>
              <NativeSelect value={form.to_warehouse_id} onChange={(e) => setForm({ ...form, to_warehouse_id: e.target.value })} required>
                <option value="">Select warehouse…</option>
                {warehouses?.filter((w: any) => String(w.id) !== form.warehouse_id)
                  .map((w: any) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </NativeSelect>
            </Field>
          )}
          <Field label="Quantity" required>
            <Input type="number" min="1" value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} required />
          </Field>
          {mode === 'in' && (
            <Field label="Cost per unit" required hint="What one unit cost you — this sets the stock value">
              <Input type="number" min="0" step="0.01" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} required />
            </Field>
          )}
          <Field label="Date">
            <Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          </Field>
        </FormPanel>
      )}

      <section className="space-y-2">
        <h2 className="font-semibold">Current stock</h2>
        <div className="border rounded-lg overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead>Warehouse</TableHead>
                <TableHead className="text-right">Quantity</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {levels?.length ? levels.map((l: any) => (
                <TableRow key={`${l.product?.id}-${l.warehouse?.id}`}>
                  <TableCell className="font-medium">{l.product?.name}</TableCell>
                  <TableCell>{l.warehouse?.name}</TableCell>
                  <TableCell className="text-right">{l.qty}</TableCell>
                </TableRow>
              )) : (
                <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground py-6">No stock yet.</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Movement history</h2>
        <div className="border rounded-lg overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Product</TableHead>
                <TableHead>Warehouse</TableHead>
                <TableHead className="text-right">Qty</TableHead>
                <TableHead className="text-right">Cost / unit</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={6} className="text-muted-foreground">Loading…</TableCell></TableRow>
              ) : movements?.length ? movements.map((m: any) => (
                <TableRow key={m.id}>
                  <TableCell>{m.date}</TableCell>
                  <TableCell><Badge variant={typeVariant[m.type] ?? 'outline'}>{m.type}</Badge></TableCell>
                  <TableCell className="font-medium">{m.product?.name}</TableCell>
                  <TableCell>{m.warehouse?.name}</TableCell>
                  <TableCell className="text-right">{m.qty}</TableCell>
                  <TableCell className="text-right">{formatCents(m.cost_per_unit ?? 0)}</TableCell>
                </TableRow>
              )) : (
                <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-6">No movements yet.</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </section>
    </div>
  );
}
