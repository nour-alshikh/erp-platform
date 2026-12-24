'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useCustomers, useCreateCustomer, useUpdateCustomer, useDeleteCustomer } from '@/lib/hooks/useSales';
import { formatCents, toCents, formatNumber } from '@/lib/utils/money';
import { t } from '@/lib/i18n';
import { Button, buttonVariants } from '@/components/ui/button';
import { PermissionGate } from '@/components/layout/PermissionGate';
import { Input } from '@/components/ui/input';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { apiError } from '@/components/forms';
import { toast } from 'sonner';
import { ListFilters, ListPager } from '@/components/lists';
import { useListState } from '@/lib/hooks/useList';

interface CustomerForm {
  name: string;
  email: string;
  phone: string;
  credit_limit: string;
  payment_terms_days: string;
}

const emptyForm: CustomerForm = { name: '', email: '', phone: '', credit_limit: '', payment_terms_days: '30' };

export default function CustomersPage() {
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
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t('Customers')}</h1>
        <PermissionGate permission="create-sales">
          <Button onClick={openCreate}>{t('+ New Customer')}</Button>
        </PermissionGate>
      </div>

      {showForm && (
        <div className="border rounded-xl p-6 bg-muted/20 space-y-4">
          <h2 className="font-semibold">{editing ? t('Edit Customer') : t('New Customer')}</h2>
          <form onSubmit={handleSubmit} className="grid grid-cols-2 gap-4">
            <div className="col-span-2 sm:col-span-1">
              <label className="text-sm font-medium mb-1 block">{t('Name *')}</label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">{t('Email')}</label>
              <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">{t('Phone')}</label>
              <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">{t('Credit Limit')}</label>
              <Input
                type="number"
                min="0"
                value={form.credit_limit}
                onChange={(e) => setForm({ ...form, credit_limit: e.target.value })}
                placeholder="e.g. 5000.00"
                step="0.01"
              />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">{t('Payment terms (days) *')}</label>
              <Input
                type="number"
                min="0"
                max="365"
                step="1"
                value={form.payment_terms_days}
                onChange={(e) => setForm({ ...form, payment_terms_days: e.target.value })}
                required
              />
              <p className="text-xs text-muted-foreground mt-1">
                {t('New invoices are due this many days after their date. Use 0 for due on the same day.')}
              </p>
            </div>
            <div className="col-span-2 flex gap-2">
              <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending}>
                {editing ? t('Update') : t('Create')}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setShowForm(false)}>{t('Cancel')}</Button>
            </div>
          </form>
        </div>
      )}

      <ListFilters list={list} exportName="customers" placeholder={t('Name, email or phone')} />

      {customers.isLoading ? (
        <p className="text-muted-foreground">{t('Loading…')}</p>
      ) : (
        <div className="border rounded-lg overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Name')}</TableHead>
                <TableHead>{t('Email')}</TableHead>
                <TableHead>{t('Phone')}</TableHead>
                <TableHead className="text-end">{t('Credit Limit')}</TableHead>
                <TableHead className="text-end">{t('Terms (days)')}</TableHead>
                <TableHead className="text-end">{t('Balance (AR)')}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {customers.data?.data.length ? customers.data.data.map((c: any) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium">{c.name}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{c.email ?? '—'}</TableCell>
                  <TableCell className="text-sm"><bdi>{c.phone ?? '—'}</bdi></TableCell>
                  <TableCell className="text-end">{c.credit_limit ? formatCents(c.credit_limit) : '—'}</TableCell>
                  <TableCell className="text-end">{formatNumber(c.payment_terms_days)}</TableCell>
                  <TableCell className="text-end">
                    <span className={c.balance > 0 ? 'text-amber-600 font-medium' : ''}>
                      {formatCents(c.balance)}
                    </span>
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-2">
                      <Link href={`/sales/customers/${c.id}/statement`} className={buttonVariants({ size: 'sm', variant: 'outline' })}>{t('Statement')}</Link>
                      <PermissionGate permission="edit-sales">
                        <Button size="sm" variant="outline" onClick={() => openEdit(c)}>{t('Edit')}</Button>
                      </PermissionGate>
                      <PermissionGate permission="delete-sales">
                        <Button size="sm" variant="ghost" onClick={() => handleDelete(c.id)}
                          className="text-destructive hover:text-destructive">
                          {t('Delete')}
                        </Button>
                      </PermissionGate>
                    </div>
                  </TableCell>
                </TableRow>
              )) : (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                    {list.filtered ? t('Nothing matches the filters.') : t('No customers yet.')}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}
      <ListPager list={list} query={customers} />
    </div>
  );
}
