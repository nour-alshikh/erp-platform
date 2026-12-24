'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useProducts, useDeleteProduct } from '@/lib/hooks/useInventory';
import { useCompany } from '@/lib/hooks/useSettings';
import { inventoryApi, type ProductPayload } from '@/lib/api/inventory';
import { formatCents, toCents } from '@/lib/utils/money';
import { Input } from '@/components/ui/input';
import { Field, FormPanel, apiError } from '@/components/forms';
import { Button, buttonVariants } from '@/components/ui/button';
import { PermissionGate } from '@/components/layout/PermissionGate';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { toast } from 'sonner';

export default function ProductsPage() {
  const { data: products, isLoading } = useProducts();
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
      toast.success(editingId ? 'Product updated' : 'Product added');
      setShowForm(false);
    },
    onError: (e) => toast.error(apiError(e, 'Failed to save product')),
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

  function handleDelete(id: number, name: string) {
    if (!confirm(`Delete ${name}?`)) return;
    deleteMutation.mutate(id, {
      onSuccess: () => toast.success('Product deleted'),
      onError:   () => toast.error('Failed to delete product'),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h1 className="text-2xl font-bold">Products</h1>
        <div className="flex gap-2">
          <Link href="/inventory/stock" className={buttonVariants({ variant: 'outline' })}>Stock Movements</Link>
          <PermissionGate permission="create-inventory">
            <Button onClick={openCreate}>+ New Product</Button>
          </PermissionGate>
        </div>
      </div>

      {showForm && (
        <FormPanel title={editingId ? 'Edit Product' : 'New Product'} onSubmit={handleSubmit}
          onCancel={() => setShowForm(false)} submitLabel={editingId ? 'Update' : 'Add Product'} pending={save.isPending}>
          <Field label="Product name" required className="sm:col-span-2">
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </Field>
          <Field label="SKU" hint="Your internal product code (optional)">
            <Input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
          </Field>
          <Field label="Barcode" hint="Lets the POS find the product by scanning">
            <Input value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} />
          </Field>
          <Field label="Cost price" required hint="What you usually pay the vendor per unit">
            <Input type="number" min="0" step="0.01" value={form.cost_price} onChange={(e) => setForm({ ...form, cost_price: e.target.value })} required />
          </Field>
          <Field label="Selling price" required hint="Before VAT">
            <Input type="number" min="0" step="0.01" value={form.selling_price} onChange={(e) => setForm({ ...form, selling_price: e.target.value })} required />
          </Field>
          <Field label="VAT %" hint={`Leave empty to use the company rate (${company?.tax_rate ?? 0}%). 0 means exempt.`}>
            <Input type="number" min="0" max="100" step="0.01" value={form.tax_rate} onChange={(e) => setForm({ ...form, tax_rate: e.target.value })} />
          </Field>
          <Field label="Unit of measure" hint="e.g. pcs, kg, box">
            <Input value={form.unit_of_measure} onChange={(e) => setForm({ ...form, unit_of_measure: e.target.value })} />
          </Field>
          <Field label="Reorder point" hint="Warn me when stock drops to this quantity">
            <Input type="number" min="0" value={form.reorder_point} onChange={(e) => setForm({ ...form, reorder_point: e.target.value })} />
          </Field>
        </FormPanel>
      )}

      {isLoading ? (
        <p className="text-muted-foreground">Loading…</p>
      ) : (
        <div className="border rounded-lg overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>SKU</TableHead>
                <TableHead>UOM</TableHead>
                <TableHead>Cost Price</TableHead>
                <TableHead>Selling Price</TableHead>
                <TableHead>VAT</TableHead>
                <TableHead>Reorder Point</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {products?.length ? (
                products.map((p: any) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">
                      <Link href={`/inventory/products/${p.id}`} className="hover:underline">
                        {p.name}
                      </Link>
                    </TableCell>
                    <TableCell>{p.sku ?? '—'}</TableCell>
                    <TableCell>{p.unit_of_measure ?? '—'}</TableCell>
                    <TableCell>{formatCents(p.cost_price)}</TableCell>
                    <TableCell>{formatCents(p.selling_price)}</TableCell>
                    <TableCell>{p.effective_tax_rate}%</TableCell>
                    <TableCell>{p.reorder_point}</TableCell>
                    <TableCell className="text-right space-x-2">
                      <Link
                        href={`/inventory/products/${p.id}`}
                        className={buttonVariants({ variant: 'ghost', size: 'sm' })}
                      >
                        View
                      </Link>
                      <PermissionGate permission="edit-inventory">
                        <Button variant="outline" size="sm" onClick={() => openEdit(p)}>
                          Edit
                        </Button>
                      </PermissionGate>
                      <PermissionGate permission="delete-inventory">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-destructive hover:text-destructive"
                          onClick={() => handleDelete(p.id, p.name)}
                          disabled={deleteMutation.isPending}
                        >
                          Delete
                        </Button>
                      </PermissionGate>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-muted-foreground py-8">
                    No products found.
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
