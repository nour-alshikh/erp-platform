'use client';

import { FormDialog } from '@/components/ui/dialog';
import { Presence } from '@/components/ui/presence';
import { useWarehouses, useDeleteWarehouse, useStockLevels, useCreateWarehouse, useUpdateWarehouse } from '@/lib/hooks/useInventory';
import { useState } from 'react';
import { confirm } from '@/components/ui/confirm';
import { t } from '@/lib/i18n';
import { Input } from '@/components/ui/input';
import { Field, apiError } from '@/components/forms';
import { Button } from '@/components/ui/button';
import { BranchField } from '@/components/BranchField';
import { useBranches } from '@/lib/hooks/useBranches';
import { PermissionGate } from '@/components/layout/PermissionGate';
import { toast } from 'sonner';
import { Icon } from '@/components/ui/icon';
import { LocalTable } from '@/components/DataTable';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { formatNumber } from '@/lib/utils/money';

export default function WarehousesPage() {
  const { hasPermission } = usePermissions();
  const { data: warehouses, isError } = useWarehouses();
  const { data: levels } = useStockLevels();
  const deleteMutation = useDeleteWarehouse();
  const createMutation = useCreateWarehouse();
  const updateMutation = useUpdateWarehouse();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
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

  async function handleDelete(id: number, name: string) {
    if (!(await confirm({ title: t('Delete warehouse "{name}"?', { name }), text: t('This cannot be undone.'), action: t('Delete'), icon: 'delete', danger: true }))) return;
    deleteMutation.mutate(id, {
      onSuccess: () => toast.success(t('Warehouse deleted')),
      onError:   () => toast.error(t('Failed to delete warehouse')),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t('Warehouses')}</h1>
        <PermissionGate permission="create-inventory">
          <Button onClick={openCreate}><Icon name="add_business" />{t('New Warehouse')}</Button>
        </PermissionGate>
      </div>

      <Presence>{showForm && (
        <FormDialog title={editingId ? t('Edit Warehouse') : t('New Warehouse')} onSubmit={handleSubmit}
          onCancel={() => setShowForm(false)} submitLabel={editingId ? t('Update') : t('Add Warehouse')}
          pending={createMutation.isPending || updateMutation.isPending}>
          <Field name="name" label={t('Name')} required hint={t('e.g. Main Store, Branch 2')}>
            <Input value={form.a} onChange={(e) => setForm({ ...form, a: e.target.value })} required />
          </Field>
          <Field name="location" label={t('Location / address')}>
            <Input value={form.b} onChange={(e) => setForm({ ...form, b: e.target.value })} />
          </Field>
          <BranchField value={form.c} onChange={(c) => setForm({ ...form, c })} hint={t('What this warehouse sells and receives from now on is recorded for the branch')} />
        </FormDialog>
      )}</Presence>

      <LocalTable
        rows={warehouses} failed={isError} placeholder={t('Name or location')} empty={t('No warehouses yet.')}
        columns={[
          { label: t('Name'), value: (w: any) => w.name, cell: (w) => <span className="font-medium">{w.name}</span> },
          { label: t('Location'), value: (w) => w.location, card: 'subtitle', cell: (w) => w.location && <bdi>{w.location}</bdi> },
          ...(hasBranches ? [{ label: t('Branch'), value: (w: any) => w.branch?.name, cell: (w: any) => w.branch?.name }] : []),
          { label: t('Total Units'), value: (w) => totalQty(w.id), end: true, cell: (w) => formatNumber(totalQty(w.id)) },
        ]}
        actions={(w) => [
          hasPermission('edit-inventory') && { icon: 'edit', label: t('Edit'), onSelect: () => openEdit(w) },
          hasPermission('delete-inventory') && { icon: 'delete', label: t('Delete'), danger: true, pending: deleteMutation.isPending, onSelect: () => handleDelete(w.id, w.name) },
        ]}
      />
    </div>
  );
}
