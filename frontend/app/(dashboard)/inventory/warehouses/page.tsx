'use client';

import { useWarehouses, useDeleteWarehouse, useStockLevels, useCreateWarehouse, useUpdateWarehouse } from '@/lib/hooks/useInventory';
import { useState } from 'react';
import { t } from '@/lib/i18n';
import { Input } from '@/components/ui/input';
import { Field, FormPanel, apiError } from '@/components/forms';
import { Button } from '@/components/ui/button';
import { BranchField } from '@/components/BranchField';
import { useBranches } from '@/lib/hooks/useBranches';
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
import { SearchBox, matches } from '@/components/lists';

export default function WarehousesPage() {
  const { data: warehouses, isLoading } = useWarehouses();
  const { data: levels } = useStockLevels();
  const deleteMutation = useDeleteWarehouse();
  const createMutation = useCreateWarehouse();
  const updateMutation = useUpdateWarehouse();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const shown = warehouses?.filter((w: any) => matches(search, w.name, w.location, w.branch?.name));
  const hasBranches = !!useBranches().data?.length;
  const [form, setForm] = useState({ a: '', b: '', c: '' });

  function openCreate() { setEditingId(null); setForm({ a: '', b: '', c: '' }); setShowForm(true); }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function openEdit(x: any) { setEditingId(x.id); setForm({ a: x.name ?? '', b: x.location ?? '', c: String(x.branch?.id ?? '') }); setShowForm(true); }
  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const data = { name: form.a, location: form.b || null, branch_id: form.c ? Number(form.c) : null };
    const opts = {
      onSuccess: () => { toast.success(editingId ? t('Warehouse updated') : t('Warehouse added')); setShowForm(false); },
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
    if (!confirm(t('Delete warehouse "{name}"? This cannot be undone.', { name }))) return;
    deleteMutation.mutate(id, {
      onSuccess: () => toast.success(t('Warehouse deleted')),
      onError:   () => toast.error(t('Failed to delete warehouse')),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t('Warehouses')}</h1>
        <PermissionGate permission="create-inventory">
          <Button onClick={openCreate}>{t('+ New Warehouse')}</Button>
        </PermissionGate>
      </div>

      {showForm && (
        <FormPanel title={editingId ? t('Edit Warehouse') : t('New Warehouse')} onSubmit={handleSubmit}
          onCancel={() => setShowForm(false)} submitLabel={editingId ? t('Update') : t('Add Warehouse')}
          pending={createMutation.isPending || updateMutation.isPending}>
          <Field label={t('Name')} required hint={t('e.g. Main Store, Branch 2')}>
            <Input value={form.a} onChange={(e) => setForm({ ...form, a: e.target.value })} required />
          </Field>
          <Field label={t('Location / address')}>
            <Input value={form.b} onChange={(e) => setForm({ ...form, b: e.target.value })} />
          </Field>
          <BranchField value={form.c} onChange={(c) => setForm({ ...form, c })} hint={t('What this warehouse sells and receives from now on is recorded for the branch')} />
        </FormPanel>
      )}

      <SearchBox value={search} onChange={setSearch} placeholder={t('Name or location')} />

      {isLoading ? (
        <p className="text-muted-foreground">{t('Loading…')}</p>
      ) : (
        <div className="border rounded-lg overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Name')}</TableHead>
                <TableHead>{t('Location')}</TableHead>
                {hasBranches && <TableHead>{t('Branch')}</TableHead>}
                <TableHead className="text-end">{t('Total Units')}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown?.length ? (
                shown.map((w: any) => (
                  <TableRow key={w.id}>
                    <TableCell className="font-medium">{w.name}</TableCell>
                    <TableCell><bdi>{w.location ?? '—'}</bdi></TableCell>
                    {hasBranches && <TableCell>{w.branch?.name ?? '—'}</TableCell>}
                    <TableCell className="text-end">{totalQty(w.id)}</TableCell>
                    <TableCell className="text-end space-x-2 whitespace-nowrap">
                      <PermissionGate permission="edit-inventory">
                        <Button variant="outline" size="sm" onClick={() => openEdit(w)}>{t('Edit')}</Button>
                      </PermissionGate>
                      <PermissionGate permission="delete-inventory">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-destructive hover:text-destructive"
                          onClick={() => handleDelete(w.id, w.name)}
                          disabled={deleteMutation.isPending}
                        >
                          {t('Delete')}
                        </Button>
                      </PermissionGate>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={hasBranches ? 5 : 4} className="text-center text-muted-foreground py-8">
                    {search ? t('Nothing matches the search.') : t('No warehouses yet.')}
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
