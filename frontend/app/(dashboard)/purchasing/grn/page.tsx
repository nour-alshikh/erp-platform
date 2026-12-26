'use client';
/* eslint-disable @typescript-eslint/no-explicit-any */

import { FormDialog } from '@/components/ui/dialog';
import { Presence } from '@/components/ui/presence';
import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  useGrns, useConfirmGrn, useCreateGrn, usePurchaseOrderOptions, usePurchaseOrder,
} from '@/lib/hooks/usePurchasing';
import { useWarehouses } from '@/lib/hooks/useInventory';
import { formatCents, toCents, formatNumber } from '@/lib/utils/money';
import { useRateOf } from '@/lib/hooks/useCurrencies';
import { RateField } from '@/components/CurrencyFields';
import { priceLines } from '@/lib/utils/pricing';
import { confirm } from '@/components/ui/confirm';
import { t } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { Button } from '@/components/ui/button';
import { PermissionGate } from '@/components/layout/PermissionGate';
import { StatusBadge } from '@/components/ui/status-badge';
import { DateField } from '@/components/ui/date-field';
import { Input } from '@/components/ui/input';
import { Field, SelectField, apiError, today } from '@/components/forms';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { toast } from 'sonner';
import { FilterSelect } from '@/components/lists';
import { useListState } from '@/lib/hooks/useList';
import { Icon } from '@/components/ui/icon';
import { DataTable } from '@/components/DataTable';
import { usePermissions } from '@/lib/hooks/usePermissions';

interface LineInput {
  product_id: number;
  name: string;
  ordered: number;
  qty: string;
  cost: string;
  taxRate: string;
}

export default function GrnPage() {
  const { hasPermission } = usePermissions();
  const qc = useQueryClient();
  const list = useListState('status', 'warehouse_id', 'date_from', 'date_to');
  const grns = useGrns(list.filters);
  const confirmMutation = useConfirmGrn();
  const createMutation  = useCreateGrn();
  const { data: openPos = [] } = usePurchaseOrderOptions({ status: 'sent,partially_received' });
  const { data: warehouses } = useWarehouses();

  const [showForm, setShowForm]       = useState(false);
  const [poId, setPoId]               = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [date, setDate]               = useState(today());
  const [dueDate, setDueDate]         = useState('');
  const [notes, setNotes]             = useState('');
  const [lines, setLines]             = useState<LineInput[]>([]);
  const { data: po } = usePurchaseOrder(poId ? Number(poId) : 0);
  const [typedRate, setRate]          = useState<string | null>(null);
  const rateOf = useRateOf();
  const currency = poId ? po?.currency : null;
  const rate = typedRate ?? rateOf(currency);

  // Pre-fill the lines from the selected purchase order.
  useEffect(() => {
    if (!poId || !po?.lines) { setLines([]); return; }
    setLines(po.lines.map((l: any) => ({
      product_id: l.product_id,
      name: l.product?.name ?? '#' + l.product_id,
      ordered: l.qty,
      qty: String(l.qty),
      cost: String(l.unit_cost / 100),
      taxRate: String(l.tax_rate),
    })));
  }, [po, poId]);

  const totals = priceLines(lines.map((l) => ({ qty: Number(l.qty || 0), unit_price: toCents(l.cost || '0'), tax_rate: Number(l.taxRate || 0) })));

  function openCreate() {
    setPoId(''); setRate(null); setLines([]); setWarehouseId(''); setDate(today()); setDueDate(''); setNotes(''); setShowForm(true);
  }

  function updateLine(i: number, patch: Partial<LineInput>) {
    setLines(lines.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  }

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const received = lines.filter((l) => Number(l.qty) > 0);
    if (!received.length) {
      toast.error(t('Enter a received quantity for at least one product'));
      return;
    }
    createMutation.mutate({
      purchase_order_id: Number(poId),
      warehouse_id: Number(warehouseId),
      date,
      due_date: dueDate || undefined,
      exchange_rate: currency ? Number(rate) : undefined,
      notes: notes || undefined,
      lines: received.map((l) => ({
        product_id: l.product_id,
        qty_received: Number(l.qty),
        unit_cost: toCents(l.cost || '0'),
        tax_rate: Number(l.taxRate || 0),
      })),
    }, {
      onSuccess: () => {
        toast.success(t('GRN saved as draft — click Confirm once the goods are checked'));
        setShowForm(false);
      },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  async function handleConfirm(id: number) {
    if (!(await confirm({ title: t('Confirm this GRN?'), text: t('This will update inventory stock and create a vendor bill.'), action: t('Confirm'), icon: 'task_alt' }))) return;
    confirmMutation.mutate(id, {
      onSuccess: () => {
        toast.success(t('GRN confirmed — stock updated and bill created'));
        qc.invalidateQueries({ queryKey: ['purchaseOrders'] });
        qc.invalidateQueries({ queryKey: ['stockLevels'] });
      },
      onError: (e: any) => toast.error(apiError(e, t('Failed to confirm GRN'))),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t('Goods Received Notes')}</h1>
        <PermissionGate permission="create-purchasing">
          <Button onClick={openCreate}><Icon name="move_to_inbox" />{t('Receive Goods')}</Button>
        </PermissionGate>
      </div>

      <Presence>{showForm && (
        <FormDialog
          wide
          title={t('Receive goods against a purchase order')}
          onSubmit={handleCreate}
          onCancel={() => setShowForm(false)}
          submitLabel={t('Save GRN')}
          pending={createMutation.isPending}
        >
          <Field name="purchase_order_id"
            label={t('Purchase order')}
            required
            hint={openPos.length
              ? t('Only orders that were sent to the vendor appear here')
              : t('No sent purchase orders — create one and click Send first')}
          >
            <SelectField value={poId} onChange={(e) => { setPoId(e.target.value); setRate(null); }} required>
              <option value="">{t('Select purchase order…')}</option>
              {openPos.map((p: any) => (
                <option key={p.id} value={p.id}>
                  PO-{p.id} · {p.vendor?.name} · {formatCents(p.total, p.currency)}
                </option>
              ))}
            </SelectField>
          </Field>
          <Field name="warehouse_id" label={t('Receive into warehouse')} required>
            <SelectField value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} required>
              <option value="">{t('Select warehouse…')}</option>
              {warehouses?.map((w: any) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </SelectField>
          </Field>
          <Field name="date" label={t('Date received')} required>
            <DateField value={date} onChange={(e) => setDate(e.target.value)} required />
          </Field>
          <Field name="due_date" label={t('Bill due date')} hint={t('Optional — leave empty to use the vendor\'s payment terms')}>
            <DateField min={date} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </Field>
          <RateField currency={currency} value={rate} onChange={setRate} cents={totals.total} />
          <Field name="notes" label={t('Notes')}>
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('e.g. 2 boxes damaged')} />
          </Field>

          {lines.length > 0 && (
            <div className="sm:col-span-2 rounded-xl border bg-card overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('Product')}</TableHead>
                    <TableHead className="text-end">{t('Ordered')}</TableHead>
                    <TableHead className="w-32">{t('Received')}</TableHead>
                    <TableHead className="w-36">{t('Unit cost')}</TableHead>
                    <TableHead className="w-28">{t('VAT %')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lines.map((l, i) => (
                    <TableRow key={l.product_id}>
                      <TableCell className="font-medium"><bdi>{l.name}</bdi></TableCell>
                      <TableCell className="text-end">{formatNumber(l.ordered)}</TableCell>
                      <TableCell>
                        <Input type="number" min="0" value={l.qty} onChange={(e) => updateLine(i, { qty: e.target.value })} />
                      </TableCell>
                      <TableCell>
                        <Input type="number" money min="0" step="0.01" value={l.cost} onChange={(e) => updateLine(i, { cost: e.target.value })} />
                      </TableCell>
                      <TableCell>
                        <Input type="number" min="0" max="100" step="0.01" aria-label={t('VAT %')} value={l.taxRate} onChange={(e) => updateLine(i, { taxRate: e.target.value })} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <p className="text-sm px-3 pt-3 text-end">
                {t('VAT')} {formatCents(totals.tax)} · <span className="font-semibold">{t('Bill total {total}', { total: formatCents(totals.total, currency) })}</span>
              </p>
              <p className="text-xs text-muted-foreground p-3">
                {t('Set “Received” to what actually arrived. Use 0 for items that have not come yet — you can receive them later with another GRN.')}
              </p>
            </div>
          )}
        </FormDialog>
      )}</Presence>

      <DataTable
        list={list} query={grns} dates exportName="grn" placeholder={t('Number or vendor')}
        empty={t('No goods received yet.')}
        filters={<>
          <FilterSelect list={list} name="status" all={t('All statuses')} values={['draft', 'confirmed']} />
          <FilterSelect list={list} name="warehouse_id" all={t('All warehouses')}
            options={(warehouses ?? []).map((w: { id: number; name: string }) => ({ value: w.id, label: w.name }))} />
        </>}
        columns={[
          { label: t('GRN #'), sort: 'id', cell: (g) => <span className="font-medium">GRN-{g.id}</span> },
          { label: t('Purchase Order'), sort: 'purchase_order_id', cell: (g) => `PO-${g.purchase_order_id}` },
          { label: t('Vendor'), sort: 'purchaseOrder.vendor.name', card: 'subtitle', cell: (g) => g.purchase_order?.vendor?.name },
          { label: t('Warehouse'), sort: 'warehouse.name', cell: (g) => g.warehouse?.name },
          { label: t('Date'), sort: 'date', cell: (g) => formatDate(g.date) },
          { label: t('Status'), sort: 'status', card: 'badge', cell: (g) => <StatusBadge status={g.status} /> },
        ]}
        actions={(g) => (hasPermission('manage-vendors') ? [
          g.status === 'draft' && { icon: 'task_alt', label: t('Confirm'), pending: confirmMutation.isPending, onSelect: () => handleConfirm(g.id) },
          g.status === 'confirmed' && { icon: 'assignment_return', label: t('Return'), href: `/purchasing/returns/new?grn_id=${g.id}` },
        ] : [])}
      />
    </div>
  );
}
