'use client';

import { useVendors, useDeleteVendor, useCreateVendor, useUpdateVendor } from '@/lib/hooks/usePurchasing';
import { useState } from 'react';
import Link from 'next/link';
import { Input } from '@/components/ui/input';
import { Field, FormPanel, apiError } from '@/components/forms';
import { formatCents } from '@/lib/utils/money';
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

export default function VendorsPage() {
  const { data: vendors, isLoading } = useVendors();
  const deleteMutation = useDeleteVendor();
  const createMutation = useCreateVendor();
  const updateMutation = useUpdateVendor();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({ a: '', b: '', c: '', terms: '30' });

  function openCreate() { setEditingId(null); setForm({ a: '', b: '', c: '', terms: '30' }); setShowForm(true); }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function openEdit(x: any) { setEditingId(x.id); setForm({ a: x.name ?? '', b: x.email ?? '', c: x.phone ?? '', terms: String(x.payment_terms_days) }); setShowForm(true); }
  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const data = { name: form.a, email: form.b || null, phone: form.c || null, payment_terms_days: Number(form.terms) };
    const opts = {
      onSuccess: () => { toast.success(editingId ? 'Vendor updated' : 'Vendor added'); setShowForm(false); },
      onError: (err: unknown) => toast.error(apiError(err)),
    };
    if (editingId) updateMutation.mutate({ id: editingId, data }, opts);
    else createMutation.mutate(data, opts);
  }


  function handleDelete(id: number, name: string) {
    if (!confirm(`Delete vendor "${name}"?`)) return;
    deleteMutation.mutate(id, {
      onSuccess: () => toast.success('Vendor deleted'),
      onError:   () => toast.error('Failed to delete vendor'),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Vendors</h1>
        <PermissionGate permission="create-purchasing">
          <Button onClick={openCreate}>+ New Vendor</Button>
        </PermissionGate>
      </div>

      {showForm && (
        <FormPanel title={editingId ? 'Edit Vendor' : 'New Vendor'} onSubmit={handleSubmit}
          onCancel={() => setShowForm(false)} submitLabel={editingId ? 'Update' : 'Add Vendor'}
          pending={createMutation.isPending || updateMutation.isPending}>
          <Field label="Vendor name" required hint="The company or person you buy from">
            <Input value={form.a} onChange={(e) => setForm({ ...form, a: e.target.value })} required />
          </Field>
          <Field label="Email">
            <Input type="email" value={form.b} onChange={(e) => setForm({ ...form, b: e.target.value })} />
          </Field>
          <Field label="Phone">
            <Input value={form.c} onChange={(e) => setForm({ ...form, c: e.target.value })} />
          </Field>
          <Field label="Payment terms (days)" required
            hint="New bills are due this many days after the goods are received. Use 0 for due on the same day.">
            <Input type="number" min="0" max="365" step="1" value={form.terms}
              onChange={(e) => setForm({ ...form, terms: e.target.value })} required />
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
                <TableHead>Email</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead className="text-right">Terms (days)</TableHead>
                <TableHead className="text-right">AP Balance</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {vendors?.length ? (
                vendors.map((v: any) => (
                  <TableRow key={v.id}>
                    <TableCell className="font-medium">{v.name}</TableCell>
                    <TableCell>{v.email ?? '—'}</TableCell>
                    <TableCell>{v.phone ?? '—'}</TableCell>
                    <TableCell className="text-right">{v.payment_terms_days}</TableCell>
                    <TableCell className="text-right">{formatCents(v.balance)}</TableCell>
                    <TableCell className="text-right space-x-2 whitespace-nowrap">
                      <Link href={`/purchasing/vendors/${v.id}/statement`} className={buttonVariants({ size: 'sm', variant: 'outline' })}>Statement</Link>
                      <PermissionGate permission="edit-purchasing">
                        <Button variant="outline" size="sm" onClick={() => openEdit(v)}>Edit</Button>
                      </PermissionGate>
                      <PermissionGate permission="delete-purchasing">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-destructive hover:text-destructive"
                          onClick={() => handleDelete(v.id, v.name)}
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
                  <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                    No vendors found.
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
