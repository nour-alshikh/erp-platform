'use client';

import { FormDialog } from '@/components/ui/dialog';
import { Presence } from '@/components/ui/presence';
import { useState } from 'react';
import { confirm } from '@/components/ui/confirm';
import { toast } from 'sonner';
import type { Branch, BranchPayload } from '@/lib/api/settings';
import { useBranches, useDeleteBranch, useSaveBranch } from '@/lib/hooks/useBranches';
import { t } from '@/lib/i18n';
import { Field, apiError } from '@/components/forms';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Icon } from '@/components/ui/icon';
import { LocalTable } from '@/components/DataTable';
import { formatNumber } from '@/lib/utils/money';

const emptyForm: BranchPayload = { name: '', address: '', phone: '' };

export default function BranchesPage() {
  const { data: branches, isError } = useBranches();
  const save = useSaveBranch();
  const remove = useDeleteBranch();
  const [editing, setEditing] = useState<Branch | 'new' | null>(null);
  const [form, setForm] = useState<BranchPayload>(emptyForm);

  const current = editing === 'new' ? null : editing;

  function open(branch: Branch | 'new') {
    setEditing(branch);
    setForm(branch === 'new' ? emptyForm : { name: branch.name, address: branch.address ?? '', phone: branch.phone ?? '' });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    save.mutate({ id: current?.id ?? null, data: { name: form.name, address: form.address || null, phone: form.phone || null } }, {
      onSuccess: () => { toast.success(t('Branch saved')); setEditing(null); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  async function handleDelete(branch: Branch) {
    if (!(await confirm({ title: t('Delete {name}?', { name: branch.name }), text: t('This cannot be undone.'), action: t('Delete'), icon: 'delete', danger: true }))) return;
    remove.mutate(branch.id, {
      onSuccess: () => toast.success(t('Branch deleted')),
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t('Branches')}</h1>
        <Button onClick={() => open('new')}><Icon name="add_business" />{t('New Branch')}</Button>
      </div>
      <p className="text-sm text-muted-foreground max-w-3xl">
        {t('Choose the branch of each warehouse and employee. Sales, purchases and salaries are then recorded for that branch, and the income statement shows the profit of each one. Entries saved before the choice do not change.')}
      </p>

      <Presence>{editing && (
        <FormDialog title={current ? t('Edit {name}', { name: current.name }) : t('New Branch')} onSubmit={handleSubmit} onCancel={() => setEditing(null)} pending={save.isPending}>
          <Field name="name" label={t('Name')} required>
            <Input value={form.name} maxLength={255} onChange={(e) => setForm({ ...form, name: e.target.value })} required autoFocus />
          </Field>
          <Field name="phone" label={t('Phone')}>
            <Input value={form.phone ?? ''} maxLength={50} dir="ltr" onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </Field>
          <Field name="address" label={t('Address')} className="sm:col-span-2">
            <Input value={form.address ?? ''} maxLength={500} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </Field>
        </FormDialog>
      )}</Presence>

      <LocalTable
        rows={branches} failed={isError} placeholder={t('Name, address or phone')}
        empty={t('No branches. A company that works from one place does not need any.')}
        columns={[
          { label: t('Name'), value: (b) => b.name, cell: (b) => <span className="font-medium">{b.name}</span> },
          { label: t('Address'), value: (b) => b.address, card: 'subtitle', cell: (b) => b.address && <bdi>{b.address}</bdi> },
          { label: t('Phone'), value: (b) => b.phone, cell: (b) => b.phone && <bdi>{b.phone}</bdi> },
          { label: t('Warehouses'), value: (b) => b.warehouses_count, end: true, cell: (b) => formatNumber(b.warehouses_count) },
          { label: t('Employees'), value: (b) => b.employees_count, end: true, cell: (b) => formatNumber(b.employees_count) },
        ]}
        actions={(b) => [
          { icon: 'edit', label: t('Edit'), onSelect: () => open(b) },
          { icon: 'delete', label: t('Delete'), danger: true, pending: remove.isPending, onSelect: () => handleDelete(b) },
        ]}
      />
    </div>
  );
}
