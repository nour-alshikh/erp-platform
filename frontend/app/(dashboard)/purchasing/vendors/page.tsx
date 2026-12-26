'use client';

import { FormDialog } from '@/components/ui/dialog';
import { Presence } from '@/components/ui/presence';
import { useVendors, useDeleteVendor, useCreateVendor, useUpdateVendor } from '@/lib/hooks/usePurchasing';
import { useState } from 'react';
import { confirm } from '@/components/ui/confirm';
import { t } from '@/lib/i18n';
import { Input } from '@/components/ui/input';
import { Field, apiError } from '@/components/forms';
import { formatCents, formatNumber } from '@/lib/utils/money';
import { Button } from '@/components/ui/button';
import { PermissionGate } from '@/components/layout/PermissionGate';
import { toast } from 'sonner';
import { useListState } from '@/lib/hooks/useList';
import { Icon } from '@/components/ui/icon';
import { DataTable } from '@/components/DataTable';
import { usePermissions } from '@/lib/hooks/usePermissions';

export default function VendorsPage() {
  const { hasPermission } = usePermissions();
  const list = useListState();
  const vendors = useVendors(list.filters);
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
      onSuccess: () => { toast.success(editingId ? t('Vendor updated') : t('Vendor added')); setShowForm(false); },
      onError: (err: unknown) => toast.error(apiError(err)),
    };
    if (editingId) updateMutation.mutate({ id: editingId, data }, opts);
    else createMutation.mutate(data, opts);
  }


  async function handleDelete(id: number, name: string) {
    if (!(await confirm({ title: t('Delete vendor "{name}"?', { name }), text: t('This cannot be undone.'), action: t('Delete'), icon: 'delete', danger: true }))) return;
    deleteMutation.mutate(id, {
      onSuccess: () => toast.success(t('Vendor deleted')),
      onError:   () => toast.error(t('Failed to delete vendor')),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t('Vendors')}</h1>
        <PermissionGate permission="create-purchasing">
          <Button onClick={openCreate}><Icon name="add_business" />{t('New Vendor')}</Button>
        </PermissionGate>
      </div>

      <Presence>{showForm && (
        <FormDialog title={editingId ? t('Edit Vendor') : t('New Vendor')} onSubmit={handleSubmit}
          onCancel={() => setShowForm(false)} submitLabel={editingId ? t('Update') : t('Add Vendor')}
          pending={createMutation.isPending || updateMutation.isPending}>
          <Field name="name" label={t('Vendor name')} required hint={t('The company or person you buy from')}>
            <Input value={form.a} onChange={(e) => setForm({ ...form, a: e.target.value })} required />
          </Field>
          <Field name="email" label={t('Email')}>
            <Input type="email" value={form.b} onChange={(e) => setForm({ ...form, b: e.target.value })} />
          </Field>
          <Field name="phone" label={t('Phone')}>
            <Input value={form.c} onChange={(e) => setForm({ ...form, c: e.target.value })} />
          </Field>
          <Field name="payment_terms_days" label={t('Payment terms (days)')} required
            hint={t('New bills are due this many days after the goods are received. Use 0 for due on the same day.')}>
            <Input type="number" min="0" max="365" step="1" value={form.terms}
              onChange={(e) => setForm({ ...form, terms: e.target.value })} required />
          </Field>
        </FormDialog>
      )}</Presence>

      <DataTable
        list={list} query={vendors} exportName="vendors" placeholder={t('Name, email or phone')}
        empty={t('No vendors found.')}
        columns={[
          { label: t('Name'), sort: 'name', cell: (v) => <span className="font-medium">{v.name}</span> },
          { label: t('Email'), sort: 'email', card: 'subtitle', cell: (v) => v.email },
          { label: t('Phone'), sort: 'phone', cell: (v) => v.phone && <bdi>{v.phone}</bdi> },
          { label: t('Terms (days)'), sort: 'payment_terms_days', end: true, cell: (v) => formatNumber(v.payment_terms_days) },
          { label: t('AP Balance'), sort: 'balance', end: true, cell: (v) => formatCents(v.balance) },
        ]}
        actions={(v) => [
          { icon: 'summarize', label: t('Statement'), href: `/purchasing/vendors/${v.id}/statement` },
          hasPermission('edit-purchasing') && { icon: 'edit', label: t('Edit'), onSelect: () => openEdit(v) },
          hasPermission('delete-purchasing') && { icon: 'delete', label: t('Delete'), danger: true, pending: deleteMutation.isPending, onSelect: () => handleDelete(v.id, v.name) },
        ]}
      />
    </div>
  );
}
