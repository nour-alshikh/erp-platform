'use client';

import { useWarehouses, useDeleteWarehouse, useStockLevels, useCreateWarehouse, useUpdateWarehouse } from '@/lib/hooks/useInventory';
import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Field, FormPanel, apiError } from '@/components/forms';
import { Button } from '@/components/ui/button';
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

export default function WarehousesPage() {
  const { data: warehouses, isLoading } = useWarehouses();
  const { data: levels } = useStockLevels();
  const deleteMutation = useDeleteWarehouse();
  const createMutation = useCreateWarehouse();
  const updateMutation = useUpdateWarehouse();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({ a: '', b: '', c: '' });

  function openCreate() { setEditingId(null); setForm({ a: '', b: '', c: '' }); setShowForm(true); }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function openEdit(x: any) { setEditingId(x.id); setForm({ a: x.name ?? '', b: x.location ?? '', c: '' }); setShowForm(true); }
  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const data = { name: form.a, location: form.b || null };
    const opts = {
      onSuccess: () => { toast.success(editingId ? 'Warehouse updated' : 'Warehouse added'); setShowForm(false); },
      onError: (err: unknown) => toast.error(apiError(err)),
    };
    if (editingId) updateMutation.mutate({ id: editingId, data }, opts);
    else createMutation.mutate(data, opts);
  }


  function totalQty(warehouseId: number): number {
    if (!levels) return 0;
    return levels
      .filter((l: any) => l.warehouse?.id === warehouseId)
      .reduce((sum: number, l: any) => sum + l.qty, 0);
  }

  function handleDelete(id: number, name: string) {
    if (!confirm(`Delete warehouse "${name}"? This cannot be undone.`)) return;
    deleteMutation.mutate(id, {
      onSuccess: () => toast.success('Warehouse deleted'),
      onError:   () => toast.error('Failed to delete warehouse'),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Warehouses</h1>
        <PermissionGate permission="create-inventory">
          <Button onClick={openCreate}>+ New Warehouse</Button>
        </PermissionGate>
      </div>

      {showForm && (
        <FormPanel title={editingId ? 'Edit Warehouse' : 'New Warehouse'} onSubmit={handleSubmit}
          onCancel={() => setShowForm(false)} submitLabel={editingId ? 'Update' : 'Add Warehouse'}
          pending={createMutation.isPending || updateMutation.isPending}>
          <Field label="Name" required hint="e.g. Main Store, Branch 2">
            <Input value={form.a} onChange={(e) => setForm({ ...form, a: e.target.value })} required />
          </Field>
          <Field label="Location / address">
            <Input value={form.b} onChange={(e) => setForm({ ...form, b: e.target.value })} />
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
                <TableHead>Location</TableHead>
                <TableHead className="text-right">Total Units</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {warehouses?.length ? (
                warehouses.map((w: any) => (
                  <TableRow key={w.id}>
                    <TableCell className="font-medium">{w.name}</TableCell>
                    <TableCell>{w.location ?? '—'}</TableCell>
                    <TableCell className="text-right">{totalQty(w.id)}</TableCell>
                    <TableCell className="text-right space-x-2 whitespace-nowrap">
                      <PermissionGate permission="edit-inventory">
                        <Button variant="outline" size="sm" onClick={() => openEdit(w)}>Edit</Button>
                      </PermissionGate>
                      <PermissionGate permission="delete-inventory">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-destructive hover:text-destructive"
                          onClick={() => handleDelete(w.id, w.name)}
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
                  <TableCell colSpan={4} className="text-center text-muted-foreground py-8">
                    No warehouses found.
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
