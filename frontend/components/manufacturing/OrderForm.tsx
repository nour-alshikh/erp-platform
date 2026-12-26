'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import type { ManufacturingOrder } from '@/lib/api/manufacturing';
import { useWarehouses } from '@/lib/hooks/useInventory';
import { useBomOptions, useSaveManufacturingOrder } from '@/lib/hooks/useManufacturing';
import { t, term } from '@/lib/i18n';
import { formatNumber } from '@/lib/utils/money';
import { Field, FormPanel, SelectField, apiError, today } from '@/components/forms';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';

export const OrderStatus = ({ status }: { status: ManufacturingOrder['status'] }) =>
  <Badge variant={status === 'done' ? 'default' : status === 'cancelled' ? 'destructive' : 'secondary'}>{term(status)}</Badge>;

/** `productId`: chosen on the page before. */
export function OrderForm({ order, productId, onClose, onSaved }: {
  order?: ManufacturingOrder;
  productId?: string;
  onClose: () => void;
  onSaved?: (order: ManufacturingOrder) => void;
}) {
  const save = useSaveManufacturingOrder();
  const { data: boms = [] } = useBomOptions();
  const { data: warehouses = [] } = useWarehouses() as { data?: { id: number; name: string }[] };
  const [product, setProduct] = useState(String(order?.product.id ?? productId ?? ''));
  const [chosen, setWarehouse] = useState(order ? String(order.warehouse.id) : '');
  const [qty, setQty] = useState(String(order?.qty ?? ''));
  const [date, setDate] = useState(order?.date ?? today());
  const [notes, setNotes] = useState(order?.notes ?? '');
  const [reserve, setReserve] = useState(order?.reserve_materials ?? true);
  const warehouse = chosen || String(warehouses[0]?.id ?? '');
  const bom = boms.find((b) => String(b.product.id) === product);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    save.mutate({ id: order?.id, data: { product_id: Number(product), warehouse_id: Number(warehouse), qty: Number(qty), date, reserve_materials: reserve, notes: notes || null } }, {
      onSuccess: (saved) => { toast.success(t('{number} saved', { number: saved.number })); onSaved?.(saved); onClose(); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <FormPanel title={order ? t('Edit {name}', { name: order.number }) : t('New Manufacturing Order')} onSubmit={handleSubmit} onCancel={onClose} pending={save.isPending}>
      {!order && (
        <Field name="product_id" label={t('Product')} required hint={t('Only products with a bill of materials')}>
          <SelectField value={product} onChange={(e) => setProduct(e.target.value)} required>
            <option value="">{t('Choose…')}</option>
            {boms.map((b) => <option key={b.id} value={b.product.id}>{b.product.name}</option>)}
          </SelectField>
        </Field>
      )}
      <Field name="qty" label={t('Quantity')} required hint={bom ? t('The free materials in all warehouses are enough for {count}', { count: formatNumber(bom.can_make) }) : undefined}>
        <Input type="number" min="1" step="1" value={qty} onChange={(e) => setQty(e.target.value)} required />
      </Field>
      <Field name="warehouse_id" label={t('Warehouse')} required hint={t('Materials leave it and the product enters it')}>
        <SelectField value={warehouse} onChange={(e) => setWarehouse(e.target.value)} required>
          {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
        </SelectField>
      </Field>
      <Field name="date" label={t('Planned for')} required><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
      <Field name="notes" label={t('Notes')} className={order ? 'sm:col-span-2' : undefined}><Input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} /></Field>
      <label className="flex items-start gap-2 text-sm sm:col-span-2">
        <Checkbox className="mt-0.5" checked={reserve} onChange={(e) => setReserve(e.target.checked)} />
        <span>{t('Reserve the materials')}<span className="block text-muted-foreground">{t('Until the order is done or cancelled, they cannot be sold, transferred or used by a later order.')}</span></span>
      </label>
    </FormPanel>
  );
}
