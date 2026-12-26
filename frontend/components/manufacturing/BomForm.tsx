'use client';

import { FormDialog } from '@/components/ui/dialog';
import { useState } from 'react';
import { toast } from 'sonner';
import type { Bom } from '@/lib/api/manufacturing';
import { useProductOptions } from '@/lib/hooks/useInventory';
import { useSaveBom } from '@/lib/hooks/useManufacturing';
import { t } from '@/lib/i18n';
import { toCents } from '@/lib/utils/money';
import { Field, SelectField, apiError } from '@/components/forms';
import { Button } from '@/components/ui/button';
import { MoneyInput } from '@/components/CurrencyFields';
import { Input } from '@/components/ui/input';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';

interface Product { id: number; name: string; unit_of_measure: string }
interface Row { key: number; product: string; qty: string }

export function BomForm({ bom, onClose }: { bom?: Bom; onClose: () => void }) {
  const save = useSaveBom();
  const { data: products = [] } = useProductOptions() as { data?: Product[] };
  const [product, setProduct] = useState(String(bom?.product.id ?? ''));
  const [qty, setQty] = useState(String(bom?.qty ?? 1));
  const [labour, setLabour] = useState(bom?.labour_cost ? String(bom.labour_cost / 100) : '');
  const [notes, setNotes] = useState(bom?.notes ?? '');
  const [rows, setRows] = useState<Row[]>(() => bom?.lines.map((l, key) => ({ key, product: String(l.product.id), qty: String(l.qty) })) ?? [{ key: 0, product: '', qty: '1' }]);
  const change = (key: number, value: Partial<Row>) => setRows(rows.map((r) => (r.key === key ? { ...r, ...value } : r)));

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    save.mutate({
      id: bom?.id,
      data: {
        product_id: Number(product), qty: Number(qty), labour_cost: labour ? toCents(labour) : 0, notes: notes || null,
        lines: rows.map((r) => ({ product_id: Number(r.product), qty: Number(r.qty) })),
      },
    }, {
      onSuccess: (saved) => { toast.success(t('{name} saved', { name: saved.product.name })); onClose(); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <FormDialog title={bom ? t('Edit {name}', { name: bom.product.name }) : t('New Bill of Materials')} onSubmit={handleSubmit} onCancel={onClose} pending={save.isPending}>
      {!bom && (
        <Field name="product_id" label={t('Product you make')} required hint={t('Add it to the products first')}>
          <SelectField value={product} onChange={(e) => setProduct(e.target.value)} required>
            <option value="">{t('Choose…')}</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </SelectField>
        </Field>
      )}
      <Field name="qty" label={t('Quantity it makes')} required hint={t('If one unit takes part of a material, write the recipe for 10 or 100 units')}>
        <Input type="number" min="1" step="1" value={qty} onChange={(e) => setQty(e.target.value)} required />
      </Field>

      <fieldset className="sm:col-span-2 space-y-2">
        <legend className="mb-1 text-sm font-medium">{t('Materials for this quantity')}</legend>
        {rows.map((r, i) => (
          <div key={r.key} className="flex items-center gap-2">
            <SelectField className="min-w-0 flex-1" aria-label={t('Material {number}', { number: i + 1 })} value={r.product} onChange={(e) => change(r.key, { product: e.target.value })} required>
              <option value="">{t('Choose…')}</option>
              {products.filter((p) => String(p.id) !== product && (String(p.id) === r.product || !rows.some((x) => x.product === String(p.id))))
                .map((p) => <option key={p.id} value={p.id}>{p.name} ({p.unit_of_measure})</option>)}
            </SelectField>
            <Input type="number" min="1" step="1" className="w-24" aria-label={t('Quantity of material {number}', { number: i + 1 })} value={r.qty} onChange={(e) => change(r.key, { qty: e.target.value })} required />
            <IconButton icon="delete" label={t('Remove material {number}', { number: i + 1 })} disabled={rows.length === 1} onClick={() => setRows(rows.filter((x) => x.key !== r.key))} />
          </div>
        ))}
        <Button type="button" size="sm" variant="outline" onClick={() => setRows([...rows, { key: Math.max(...rows.map((r) => r.key)) + 1, product: '', qty: '1' }])}><Icon name="playlist_add" />{t('Add a material')}</Button>
      </fieldset>

      <Field name="labour_cost" label={t('Work and running costs')} hint={t('Wages, power and so on for this quantity. They become part of the cost of the product.')}>
        <MoneyInput min="0" value={labour} onChange={(e) => setLabour(e.target.value)} />
      </Field>
      <Field name="notes" label={t('Notes')}><Input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} /></Field>
    </FormDialog>
  );
}
