'use client';

import { useState } from 'react';
import { useCustomers, useCreateCustomer, useUpdateCustomer, useDeleteCustomer } from '@/lib/hooks/useSales';
import { formatCents, toCents, formatNumber } from '@/lib/utils/money';
import { t } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import { PermissionGate } from '@/components/layout/PermissionGate';
import { Input } from '@/components/ui/input';
import { Field, apiError } from '@/components/forms';
import { toast } from 'sonner';
import { useListState } from '@/lib/hooks/useList';
import { Icon } from '@/components/ui/icon';
import { Card } from '@/components/ui/card';
import { DataTable } from '@/components/DataTable';
import { usePermissions } from '@/lib/hooks/usePermissions';

interface CustomerForm {
  name: string;
  email: string;
  phone: string;
  credit_limit: string;
  payment_terms_days: string;
}

const emptyForm: CustomerForm = { name: '', email: '', phone: '', credit_limit: '', payment_terms_days: '30' };

export default function CustomersPage() {
  const { hasPermission } = usePermissions();
  const list = useListState();
  const customers = useCustomers(list.filters);
  const createMutation = useCreateCustomer();
  const updateMutation = useUpdateCustomer();
  const deleteMutation = useDeleteCustomer();

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing]   = useState<any>(null);
  const [form, setForm]         = useState<CustomerForm>(emptyForm);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setShowForm(true);
  }

  function openEdit(c: any) {
    setEditing(c);
    setForm({
      name:         c.name,
      email:        c.email ?? '',
      phone:        c.phone ?? '',
      credit_limit: c.credit_limit ? String(c.credit_limit / 100) : '',
      payment_terms_days: String(c.payment_terms_days),
    });
    setShowForm(true);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      name:         form.name,
      email:        form.email || undefined,
      phone:        form.phone || undefined,
      credit_limit: form.credit_limit ? toCents(form.credit_limit) : undefined,
      payment_terms_days: Number(form.payment_terms_days),
    };
    if (editing) {
      updateMutation.mutate(
        { id: editing.id, data: payload },
        {
          onSuccess: () => { toast.success(t('Customer updated')); setShowForm(false); },
          onError: (e: any) => toast.error(apiError(e, t('Failed'))),
        },
      );
    } else {
      createMutation.mutate(payload, {
        onSuccess: () => { toast.success(t('Customer created')); setShowForm(false); },
        onError: (e: any) => toast.error(apiError(e, t('Failed'))),
      });
    }
  }

  function handleDelete(id: number) {
    if (!confirm(t('Delete this customer?'))) return;
    deleteMutation.mutate(id, {
      onSuccess: () => toast.success(t('Customer deleted')),
      onError: (e: any) => toast.error(apiError(e, t('Failed'))),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t('Customers')}</h1>
        <PermissionGate permission="create-sales">
          <Button onClick={openCreate}><Icon name="person_add" />{t('New Customer')}</Button>
        </PermissionGate>
      </div>

      {showForm && (
        <Card title={editing ? t('Edit Customer') : t('New Customer')}>
          <form onSubmit={handleSubmit} className="grid grid-cols-2 gap-4">
            <Field name="name" label={t('Name')} required className="col-span-2 sm:col-span-1">
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </Field>
            <Field name="email" label={t('Email')}>
              <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </Field>
            <Field name="phone" label={t('Phone')}>
              <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </Field>
            <Field name="credit_limit" label={t('Credit Limit')}>
              <Input
                type="number"
                min="0"
                value={form.credit_limit}
                onChange={(e) => setForm({ ...form, credit_limit: e.target.value })}
                placeholder="e.g. 5000.00"
                step="0.01"
              />
            </Field>
            <Field name="payment_terms_days" label={t('Payment terms (days)')} required hint={t('New invoices are due this many days after their date. Use 0 for due on the same day.')}>
              <Input
                type="number"
                min="0"
                max="365"
                step="1"
                value={form.payment_terms_days}
                onChange={(e) => setForm({ ...form, payment_terms_days: e.target.value })}
                required
              />
            </Field>
            <div className="col-span-2 flex gap-2">
              <Button type="submit" loading={createMutation.isPending || updateMutation.isPending}>
                <Icon name="task_alt" />{editing ? t('Update') : t('Create')}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setShowForm(false)}><Icon name="close" />{t('Cancel')}</Button>
            </div>
          </form>
        </Card>
      )}

      <DataTable
        list={list} query={customers} exportName="customers" placeholder={t('Name, email or phone')}
        empty={t('No customers yet.')}
        columns={[
          { label: t('Name'), sort: 'name', cell: (c) => <span className="font-medium">{c.name}</span> },
          { label: t('Email'), sort: 'email', card: 'subtitle', className: 'text-muted-foreground', cell: (c) => c.email },
          { label: t('Phone'), sort: 'phone', cell: (c) => c.phone && <bdi>{c.phone}</bdi> },
          { label: t('Credit Limit'), sort: 'credit_limit', end: true, cell: (c) => (c.credit_limit ? formatCents(c.credit_limit) : null) },
          { label: t('Terms (days)'), sort: 'payment_terms_days', end: true, cell: (c) => formatNumber(c.payment_terms_days) },
          { label: t('Balance (AR)'), sort: 'balance', end: true, cell: (c) => <span className={c.balance > 0 ? 'font-medium text-warning' : ''}>{formatCents(c.balance)}</span> },
        ]}
        actions={(c) => [
          { icon: 'summarize', label: t('Statement'), href: `/sales/customers/${c.id}/statement` },
          hasPermission('edit-sales') && { icon: 'edit', label: t('Edit'), onSelect: () => openEdit(c) },
          hasPermission('delete-sales') && { icon: 'delete', label: t('Delete'), danger: true, pending: deleteMutation.isPending, onSelect: () => handleDelete(c.id) },
        ]}
      />
    </div>
  );
}
