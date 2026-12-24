'use client';
/* eslint-disable @typescript-eslint/no-explicit-any */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import {
  useGrns, useConfirmGrn, useCreateGrn, usePurchaseOrders, usePurchaseOrder,
} from '@/lib/hooks/usePurchasing';
import { useWarehouses } from '@/lib/hooks/useInventory';
import { formatCents, toCents } from '@/lib/utils/money';
import { priceLines } from '@/lib/utils/pricing';
import { Button, buttonVariants } from '@/components/ui/button';
import { PermissionGate } from '@/components/layout/PermissionGate';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Field, FormPanel, NativeSelect, apiError, today } from '@/components/forms';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { toast } from 'sonner';

interface LineInput {
  product_id: number;
  name: string;
  ordered: number;
  qty: string;
  cost: string;
  taxRate: string;
}

export default function GrnPage() {
  const qc = useQueryClient();
  const { data: grns, isLoading } = useGrns();
  const confirmMutation = useConfirmGrn();
  const createMutation  = useCreateGrn();
  const { data: pos }        = usePurchaseOrders();
  const { data: warehouses } = useWarehouses();

  const [showForm, setShowForm]       = useState(false);
  const [poId, setPoId]               = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [date, setDate]               = useState(today());
  const [dueDate, setDueDate]         = useState('');
  const [notes, setNotes]             = useState('');
  const [lines, setLines]             = useState<LineInput[]>([]);
  const { data: po } = usePurchaseOrder(poId ? Number(poId) : 0);

  const openPos = ((pos as any)?.data ?? pos ?? []).filter(
    (p: any) => p.status === 'sent' || p.status === 'partially_received',
  );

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
    setPoId(''); setLines([]); setWarehouseId(''); setDate(today()); setDueDate(''); setNotes(''); setShowForm(true);
  }

  function updateLine(i: number, patch: Partial<LineInput>) {
    setLines(lines.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  }

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const received = lines.filter((l) => Number(l.qty) > 0);
    if (!received.length) {
      toast.error('Enter a received quantity for at least one product');
      return;
    }
    createMutation.mutate({
      purchase_order_id: Number(poId),
      warehouse_id: Number(warehouseId),
      date,
      due_date: dueDate || undefined,
      notes: notes || undefined,
      lines: received.map((l) => ({
        product_id: l.product_id,
        qty_received: Number(l.qty),
        unit_cost: toCents(l.cost || '0'),
        tax_rate: Number(l.taxRate || 0),
      })),
    }, {
      onSuccess: () => {
        toast.success('GRN saved as draft — click Confirm once the goods are checked');
        setShowForm(false);
      },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  function handleConfirm(id: number) {
    if (!confirm('Confirm this GRN? This will update inventory stock and create a vendor bill.')) return;
    confirmMutation.mutate(id, {
      onSuccess: () => {
        toast.success('GRN confirmed — stock updated and bill created');
        qc.invalidateQueries({ queryKey: ['purchaseOrders'] });
        qc.invalidateQueries({ queryKey: ['stockLevels'] });
      },
      onError: (e: any) => toast.error(apiError(e, 'Failed to confirm GRN')),
    });
  }

  const rows = (grns as any)?.data ?? grns ?? [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Goods Received Notes</h1>
        <PermissionGate permission="create-purchasing">
          <Button onClick={openCreate}>+ Receive Goods</Button>
        </PermissionGate>
      </div>

      {showForm && (
        <FormPanel
          title="Receive goods against a purchase order"
          onSubmit={handleCreate}
          onCancel={() => setShowForm(false)}
          submitLabel="Save GRN"
          pending={createMutation.isPending}
        >
          <Field
            label="Purchase order"
            required
            hint={openPos.length
              ? 'Only orders that were sent to the vendor appear here'
              : 'No sent purchase orders — create one and click Send first'}
          >
            <NativeSelect value={poId} onChange={(e) => setPoId(e.target.value)} required>
              <option value="">Select purchase order…</option>
              {openPos.map((p: any) => (
                <option key={p.id} value={p.id}>
                  PO-{p.id} · {p.vendor?.name} · {formatCents(p.total)}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Receive into warehouse" required>
            <NativeSelect value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} required>
              <option value="">Select warehouse…</option>
              {warehouses?.map((w: any) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </NativeSelect>
          </Field>
          <Field label="Date received" required>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </Field>
          <Field label="Bill due date" hint="Optional — leave empty to use the vendor's payment terms">
            <Input type="date" min={date} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </Field>
          <Field label="Notes">
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. 2 boxes damaged" />
          </Field>

          {lines.length > 0 && (
            <div className="sm:col-span-2 border rounded-lg overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead className="text-right">Ordered</TableHead>
                    <TableHead className="w-32">Received</TableHead>
                    <TableHead className="w-36">Unit cost</TableHead>
                    <TableHead className="w-28">VAT %</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lines.map((l, i) => (
                    <TableRow key={l.product_id}>
                      <TableCell className="font-medium">{l.name}</TableCell>
                      <TableCell className="text-right">{l.ordered}</TableCell>
                      <TableCell>
                        <Input type="number" min="0" value={l.qty} onChange={(e) => updateLine(i, { qty: e.target.value })} />
                      </TableCell>
                      <TableCell>
                        <Input type="number" min="0" step="0.01" value={l.cost} onChange={(e) => updateLine(i, { cost: e.target.value })} />
                      </TableCell>
                      <TableCell>
                        <Input type="number" min="0" max="100" step="0.01" aria-label="VAT %" value={l.taxRate} onChange={(e) => updateLine(i, { taxRate: e.target.value })} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <p className="text-sm px-3 pt-3 text-end">
                VAT {formatCents(totals.tax)} · <span className="font-semibold">Bill total {formatCents(totals.total)}</span>
              </p>
              <p className="text-xs text-muted-foreground p-3">
                Set “Received” to what actually arrived. Use 0 for items that have not come yet — you can receive them later with another GRN.
              </p>
            </div>
          )}
        </FormPanel>
      )}

      {isLoading ? (
        <p className="text-muted-foreground">Loading…</p>
      ) : (
        <div className="border rounded-lg overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>GRN #</TableHead>
                <TableHead>Purchase Order</TableHead>
                <TableHead>Vendor</TableHead>
                <TableHead>Warehouse</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Status</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length ? (
                rows.map((g: any) => (
                  <TableRow key={g.id}>
                    <TableCell className="font-medium">GRN-{g.id}</TableCell>
                    <TableCell>PO-{g.purchase_order_id}</TableCell>
                    <TableCell>{g.purchase_order?.vendor?.name ?? '—'}</TableCell>
                    <TableCell>{g.warehouse?.name ?? '—'}</TableCell>
                    <TableCell>{g.date}</TableCell>
                    <TableCell>
                      <Badge variant={g.status === 'confirmed' ? 'default' : 'secondary'}>
                        {g.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {g.status === 'confirmed' && (
                        <PermissionGate permission="manage-vendors">
                          <Link href={`/purchasing/returns/new?grn_id=${g.id}`} className={buttonVariants({ size: 'sm', variant: 'outline' })}>
                            Return
                          </Link>
                        </PermissionGate>
                      )}
                      {g.status === 'draft' && (
                        <PermissionGate permission="manage-vendors">
                          <Button
                            size="sm"
                            onClick={() => handleConfirm(g.id)}
                            disabled={confirmMutation.isPending}
                          >
                            Confirm
                          </Button>
                        </PermissionGate>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                    No goods received yet.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
