'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import type { Branch, BranchPayload } from '@/lib/api/settings';
import { useBranches, useDeleteBranch, useSaveBranch } from '@/lib/hooks/useBranches';
import { t } from '@/lib/i18n';
import { Field, FormPanel, apiError } from '@/components/forms';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableEmpty } from '@/components/ui/table';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';

const emptyForm: BranchPayload = { name: '', address: '', phone: '' };

export default function BranchesPage() {
  const { data: branches, isLoading, isError } = useBranches();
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

  function handleDelete(branch: Branch) {
    if (!confirm(t('Delete {name}?', { name: branch.name }))) return;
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

      {editing && (
        <FormPanel title={current ? t('Edit {name}', { name: current.name }) : t('New Branch')} onSubmit={handleSubmit} onCancel={() => setEditing(null)} pending={save.isPending}>
          <Field name="name" label={t('Name')} required>
            <Input value={form.name} maxLength={255} onChange={(e) => setForm({ ...form, name: e.target.value })} required autoFocus />
          </Field>
          <Field name="phone" label={t('Phone')}>
            <Input value={form.phone ?? ''} maxLength={50} dir="ltr" onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </Field>
          <Field name="address" label={t('Address')} className="sm:col-span-2">
            <Input value={form.address ?? ''} maxLength={500} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </Field>
        </FormPanel>
      )}

      {isLoading ? (
        <p className="text-muted-foreground">{t('Loading…')}</p>
      ) : isError ? (
        <p className="text-destructive">{t('Could not load the branches.')}</p>
      ) : (
        <div className="rounded-xl border bg-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Name')}</TableHead>
                <TableHead>{t('Address')}</TableHead>
                <TableHead>{t('Phone')}</TableHead>
                <TableHead className="text-end">{t('Warehouses')}</TableHead>
                <TableHead className="text-end">{t('Employees')}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {branches?.length ? branches.map((branch) => (
                <TableRow key={branch.id}>
                  <TableCell className="font-medium">{branch.name}</TableCell>
                  <TableCell><bdi>{branch.address ?? '—'}</bdi></TableCell>
                  <TableCell><bdi>{branch.phone ?? '—'}</bdi></TableCell>
                  <TableCell className="text-end">{branch.warehouses_count}</TableCell>
                  <TableCell className="text-end">{branch.employees_count}</TableCell>
                  <TableCell className="text-end space-x-2 whitespace-nowrap">
                    <IconButton icon="edit" label={t('Edit')} onClick={() => open(branch)} />
                    <IconButton icon="delete" label={t('Delete')} variant="danger" pending={remove.isPending} onClick={() => handleDelete(branch)} />
                  </TableCell>
                </TableRow>
              )) : (
                <TableEmpty colSpan={6}>{t('No branches. A company that works from one place does not need any.')}</TableEmpty>
              )}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
