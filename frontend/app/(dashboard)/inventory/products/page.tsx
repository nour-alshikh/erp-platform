'use client';

import { FormDialog } from '@/components/ui/dialog';
import { Presence } from '@/components/ui/presence';
import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useProducts, useDeleteProduct } from '@/lib/hooks/useInventory';
import { useCompany } from '@/lib/hooks/useSettings';
import { inventoryApi, type ProductPayload } from '@/lib/api/inventory';
import { formatCents, toCents, formatNumber } from '@/lib/utils/money';
import { confirm } from '@/components/ui/confirm';
import { t } from '@/lib/i18n';
import { MoneyInput } from '@/components/CurrencyFields';
import { Input } from '@/components/ui/input';
import { Field, apiError } from '@/components/forms';
import { Button, buttonVariants } from '@/components/ui/button';
import { PermissionGate } from '@/components/layout/PermissionGate';
import { toast } from 'sonner';
import { useListState } from '@/lib/hooks/useList';
import { Icon } from '@/components/ui/icon';
import { DataTable } from '@/components/DataTable';
import { FilterSelect } from '@/components/lists';
import { usePermissions } from '@/lib/hooks/usePermissions';

export default function ProductsPage() {
  const { hasPermission } = usePermissions();
  const list = useListState('stock');
  const products = useProducts(list.filters);
  const { data: company } = useCompany();
  const deleteMutation = useDeleteProduct();
  const qc = useQueryClient();
  const empty = { name: '', sku: '', barcode: '', unit_of_measure: 'pcs', reorder_point: '0', cost_price: '', selling_price: '', tax_rate: '' };
  const [showForm, setShowForm]   = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm]           = useState(empty);

  const save = useMutation({
    mutationFn: (payload: ProductPayload) =>
      editingId ? inventoryApi.updateProduct(editingId, payload) : inventoryApi.createProduct(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['products'] });
      toast.success(editingId ? t('Product updated') : t('Product added'));
      setShowForm(false);
    },
    onError: (e) => toast.error(apiError(e, t('Failed to save product'))),
  });

  function openCreate() { setEditingId(null); setForm(empty); setShowForm(true); }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function openEdit(p: any) {
    setEditingId(p.id);
    setForm({
      name: p.name, sku: p.sku ?? '', barcode: p.barcode ?? '', unit_of_measure: p.unit_of_measure ?? 'pcs',
      reorder_point: String(p.reorder_point ?? 0),
      cost_price: String(p.cost_price / 100), selling_price: String(p.selling_price / 100),
      tax_rate: p.tax_rate == null ? '' : String(p.tax_rate),
    });
    setShowForm(true);
  }
  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    save.mutate({
      name: form.name,
      sku: form.sku || null,
      barcode: form.barcode || null,
      unit_of_measure: form.unit_of_measure || 'pcs',
      reorder_point: Number(form.reorder_point || 0),
      cost_price: toCents(form.cost_price || '0'),
      selling_price: toCents(form.selling_price || '0'),
      tax_rate: form.tax_rate === '' ? null : Number(form.tax_rate),
    });
  }

  async function handleDelete(id: number, name: string) {
    if (!(await confirm({ title: t('Delete {name}?', { name }), text: t('This cannot be undone.'), action: t('Delete'), icon: 'delete', danger: true }))) return;
    deleteMutation.mutate(id, {
      onSuccess: () => toast.success(t('Product deleted')),
      onError:   () => toast.error(t('Failed to delete product')),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h1 className="text-2xl font-bold">{t('Products')}</h1>
        <div className="flex gap-2">
          <Link href="/inventory/stock" className={buttonVariants({ variant: 'outline' })}><Icon name="swap_horiz" />{t('Stock Movements')}</Link>
          <PermissionGate permission="create-inventory">
            <Button onClick={openCreate}><Icon name="add_box" />{t('New Product')}</Button>
          </PermissionGate>
        </div>
      </div>

      <Presence>{showForm && (
        <FormDialog title={editingId ? t('Edit Product') : t('New Product')} onSubmit={handleSubmit}
          onCancel={() => setShowForm(false)} submitLabel={editingId ? t('Update') : t('Add Product')} pending={save.isPending}>
          <Field name="name" label={t('Product name')} required className="sm:col-span-2">
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </Field>
          <Field name="sku" label={t('SKU')} hint={t('Your internal product code (optional)')}>
            <Input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
          </Field>
          <Field name="barcode" label={t('Barcode')} hint={t('Lets the POS find the product by scanning')}>
            <Input value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} />
          </Field>
          <Field name="cost_price" label={t('Cost price')} required hint={t('What you usually pay the vendor per unit')}>
            <MoneyInput min="0" value={form.cost_price} onChange={(e) => setForm({ ...form, cost_price: e.target.value })} required />
          </Field>
          <Field name="selling_price" label={t('Selling price')} required hint={t('Before VAT')}>
            <MoneyInput min="0" value={form.selling_price} onChange={(e) => setForm({ ...form, selling_price: e.target.value })} required />
          </Field>
          <Field name="tax_rate" label={t('VAT %')} hint={t('Leave empty to use the company rate ({taxRate}%). 0 means exempt.', { taxRate: formatNumber(company?.tax_rate ?? 0) })}>
            <Input type="number" min="0" max="100" step="0.01" value={form.tax_rate} onChange={(e) => setForm({ ...form, tax_rate: e.target.value })} />
          </Field>
          <Field name="unit_of_measure" label={t('Unit of measure')} hint={t('e.g. pcs, kg, box')}>
            <Input value={form.unit_of_measure} onChange={(e) => setForm({ ...form, unit_of_measure: e.target.value })} />
          </Field>
          <Field name="reorder_point" label={t('Reorder point')} hint={t('Warn me when stock drops to this quantity')}>
            <Input type="number" min="0" value={form.reorder_point} onChange={(e) => setForm({ ...form, reorder_point: e.target.value })} />
          </Field>
        </FormDialog>
      )}</Presence>

      <DataTable
        list={list} query={products} exportName="products" placeholder={t('Name, SKU or barcode')}
        empty={t('No products found.')}
        filters={<FilterSelect list={list} name="stock" all={t('Any quantity')} options={[{ value: 'low', label: t('Low stock') }, { value: 'out', label: t('Nothing left') }]} />}
        columns={[
          { label: t('Name'), sort: 'name', cell: (p) => <Link href={`/inventory/products/${p.id}`} className="font-medium text-brand underline-offset-4 hover:underline"><bdi>{p.name}</bdi></Link> },
          { label: t('SKU'), sort: 'sku', card: 'subtitle', cell: (p) => p.sku },
          { label: t('UOM'), sort: 'unit_of_measure', cell: (p) => p.unit_of_measure },
          { label: t('Cost Price'), sort: 'cost_price', end: true, cell: (p) => formatCents(p.cost_price) },
          { label: t('Selling Price'), sort: 'selling_price', end: true, cell: (p) => formatCents(p.selling_price) },
          { label: t('VAT'), end: true, cell: (p) => `${formatNumber(p.effective_tax_rate)}%` },
          { label: t('Reorder Point'), sort: 'reorder_point', end: true, cell: (p) => formatNumber(p.reorder_point) },
        ]}
        actions={(p) => [
          hasPermission('edit-inventory') && { icon: 'edit', label: t('Edit'), onSelect: () => openEdit(p) },
          { icon: 'visibility', label: t('View'), href: `/inventory/products/${p.id}` },
          hasPermission('delete-inventory') && { icon: 'delete', label: t('Delete'), danger: true, pending: deleteMutation.isPending, onSelect: () => handleDelete(p.id, p.name) },
        ]}
      />
    </div>
  );
}
