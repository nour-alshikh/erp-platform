'use client';

import { useVendors, useDeleteVendor, useCreateVendor, useUpdateVendor } from '@/lib/hooks/usePurchasing';
import { useState } from 'react';
import Link from 'next/link';
import { t } from '@/lib/i18n';
import { Input } from '@/components/ui/input';
import { Field, FormPanel, apiError } from '@/components/forms';
import { formatCents, formatNumber } from '@/lib/utils/money';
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
import { ListFilters, ListPager } from '@/components/lists';
import { useListState } from '@/lib/hooks/useList';

export default function VendorsPage() {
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


  function handleDelete(id: number, name: string) {
    if (!confirm(t('Delete vendor "{name}"?', { name }))) return;
    deleteMutation.mutate(id, {
      onSuccess: () => toast.success(t('Vendor deleted')),
      onError:   () => toast.error(t('Failed to delete vendor')),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t('Vendors')}</h1>
        <PermissionGate permission="create-purchasing">
          <Button onClick={openCreate}>{t('+ New Vendor')}</Button>
        </PermissionGate>
      </div>

      {showForm && (
        <FormPanel title={editingId ? t('Edit Vendor') : t('New Vendor')} onSubmit={handleSubmit}
          onCancel={() => setShowForm(false)} submitLabel={editingId ? t('Update') : t('Add Vendor')}
          pending={createMutation.isPending || updateMutation.isPending}>
          <Field label={t('Vendor name')} required hint={t('The company or person you buy from')}>
            <Input value={form.a} onChange={(e) => setForm({ ...form, a: e.target.value })} required />
          </Field>
          <Field label={t('Email')}>
            <Input type="email" value={form.b} onChange={(e) => setForm({ ...form, b: e.target.value })} />
          </Field>
          <Field label={t('Phone')}>
            <Input value={form.c} onChange={(e) => setForm({ ...form, c: e.target.value })} />
          </Field>
          <Field label={t('Payment terms (days)')} required
            hint={t('New bills are due this many days after the goods are received. Use 0 for due on the same day.')}>
            <Input type="number" min="0" max="365" step="1" value={form.terms}
              onChange={(e) => setForm({ ...form, terms: e.target.value })} required />
          </Field>
        </FormPanel>
      )}

      <ListFilters list={list} exportName="vendors" placeholder={t('Name, email or phone')} />

      {vendors.isLoading ? (
        <p className="text-muted-foreground">{t('Loading…')}</p>
      ) : (
        <div className="border rounded-lg overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Name')}</TableHead>
                <TableHead>{t('Email')}</TableHead>
                <TableHead>{t('Phone')}</TableHead>
                <TableHead className="text-end">{t('Terms (days)')}</TableHead>
                <TableHead className="text-end">{t('AP Balance')}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {vendors.data?.data.length ? (
                vendors.data.data.map((v: any) => (
                  <TableRow key={v.id}>
                    <TableCell className="font-medium">{v.name}</TableCell>
                    <TableCell>{v.email ?? '—'}</TableCell>
                    <TableCell><bdi>{v.phone ?? '—'}</bdi></TableCell>
                    <TableCell className="text-end">{formatNumber(v.payment_terms_days)}</TableCell>
                    <TableCell className="text-end">{formatCents(v.balance)}</TableCell>
                    <TableCell className="text-end space-x-2 whitespace-nowrap">
                      <Link href={`/purchasing/vendors/${v.id}/statement`} className={buttonVariants({ size: 'sm', variant: 'outline' })}>{t('Statement')}</Link>
                      <PermissionGate permission="edit-purchasing">
                        <Button variant="outline" size="sm" onClick={() => openEdit(v)}>{t('Edit')}</Button>
                      </PermissionGate>
                      <PermissionGate permission="delete-purchasing">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-destructive hover:text-destructive"
                          onClick={() => handleDelete(v.id, v.name)}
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
                  <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                    {list.filtered ? t('Nothing matches the filters.') : t('No vendors found.')}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}
      <ListPager list={list} query={vendors} />
    </div>
  );
}
