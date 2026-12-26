'use client';

import { useState } from 'react';
import { useVendorBills, usePayBill } from '@/lib/hooks/usePurchasing';
import { formatCents, toCents } from '@/lib/utils/money';
import { useRateOf } from '@/lib/hooks/useCurrencies';
import { DocumentAmount, RateField } from '@/components/CurrencyFields';
import { t } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { Button } from '@/components/ui/button';
import { PaymentStatus } from '@/components/PaymentStatus';
import { Badge } from '@/components/ui/badge';
import { Field, SelectField, apiError, today } from '@/components/forms';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { FilterSelect } from '@/components/lists';
import { useListState, type ListState } from '@/lib/hooks/useList';
import type { VoucherMethod } from '@/lib/api/vouchers';
import { methodLabel } from '@/components/accounting/labels';
import { Icon } from '@/components/ui/icon';
import { DataTable } from '@/components/DataTable';
import { usePermissions } from '@/lib/hooks/usePermissions';

/** "Overdue" and "due soon" are two filters of the API, but one choice here. */
function DueFilter({ list }: { list: ListState }) {
  const value = list.filters.overdue ? 'overdue' : list.filters.due_within ?? '';

  return (
    <SelectField className="w-auto" aria-label={t('Any due date')} value={value}
      onChange={(e) => list.set({ overdue: e.target.value === 'overdue' ? '1' : '', due_within: e.target.value === 'overdue' ? '' : e.target.value })}>
      <option value="">{t('Any due date')}</option>
      <option value="overdue">{t('Overdue')}</option>
      <option value="7">{t('Due in 7 days or overdue')}</option>
      <option value="30">{t('Due in 30 days or overdue')}</option>
    </SelectField>
  );
}

interface PayForm {
  billId: number;
  amount: string;
  currency: string | null;
  rate: string;
  date: string;
  method: VoucherMethod;
  reference: string;
}

export default function BillsPage() {
  const { hasPermission } = usePermissions();
  const list = useListState('status', 'overdue', 'due_within', 'date_from', 'date_to');
  const bills = useVendorBills(list.filters);
  const payMutation = usePayBill();
  const rateOf = useRateOf();
  const [payForm, setPayForm] = useState<PayForm | null>(null);

  function openPayForm(bill: any) {
    setPayForm({
      billId: bill.id,
      amount: String(bill.balance_due / 100),
      currency: bill.currency,
      rate: rateOf(bill.currency),
      date:   today(),
      method: 'bank',
      reference: '',
    });
  }

  function handlePay(e: React.FormEvent) {
    e.preventDefault();
    if (!payForm) return;

    payMutation.mutate(
      {
        vendor_bill_id: payForm.billId,
        amount:         toCents(payForm.amount),
        exchange_rate:  payForm.currency ? Number(payForm.rate) : undefined,
        date:           payForm.date,
        method:         payForm.method,
        reference:      payForm.reference || undefined,
      },
      {
        onSuccess: (voucher) => {
          toast.success(t('Payment recorded: {number}', { number: voucher.number }));
          setPayForm(null);
        },
        onError: (e: any) =>
          toast.error(apiError(e, t('Payment failed'))),
      },
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t('Vendor Bills')}</h1>
      </div>

      {payForm && (
        <div className="fixed inset-0 m-0 bg-black/50 flex items-center justify-center z-50">
          <form
            onSubmit={handlePay}
            className="bg-popover border rounded-xl p-6 w-96 space-y-4 shadow-xl"
          >
            <h2 className="text-lg font-semibold">{t('Record Payment')}</h2>
            <Field name="amount" label={`${t('Amount')}${payForm.currency ? ` (${payForm.currency})` : ''}`} required>
              <Input
                type="number"
                min="0.01"
                step="0.01"
                value={payForm.amount}
                onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                required
              />
            </Field>
            <RateField currency={payForm.currency} value={payForm.rate} onChange={(rate) => setPayForm({ ...payForm, rate })} cents={toCents(payForm.amount || '0')} />
            <Field name="date" label={t('Date')} required>
              <Input
                type="date"
                value={payForm.date}
                onChange={(e) => setPayForm({ ...payForm, date: e.target.value })}
                required
              />
            </Field>
            <Field name="method" label={t('Method')}>
              <SelectField
                value={payForm.method}
                onChange={(e) => setPayForm({ ...payForm, method: e.target.value as PayForm['method'] })}
              >
                {(Object.keys(methodLabel) as VoucherMethod[]).map((m) => <option key={m} value={m}>{t(methodLabel[m])}</option>)}
              </SelectField>
            </Field>
            {payForm.method !== 'cash' && (
              <Field name="reference" label={t('Reference')}>
                <Input value={payForm.reference} maxLength={100} placeholder={t('Cheque or transfer number')} onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })} />
              </Field>
            )}
            <div className="flex gap-3">
              <Button type="submit" loading={payMutation.isPending}>
                <Icon name="payments" />{payMutation.isPending ? t('Processing…') : t('Record Payment')}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setPayForm(null)}>
                <Icon name="close" />{t('Cancel')}
              </Button>
            </div>
          </form>
        </div>
      )}

      <DataTable
        list={list} query={bills} dates exportName="bills" placeholder={t('Number or vendor')}
        empty={t('No vendor bills found.')}
        filters={<>
          <FilterSelect list={list} name="status" all={t('All statuses')} values={['unpaid', 'partial', 'paid']} />
          <DueFilter list={list} />
        </>}
        columns={[
          { label: t('Bill #'), sort: 'bill_number', cell: (b) => <span className="font-medium">{b.bill_number ?? `BILL-${b.id}`}</span> },
          { label: t('Vendor'), sort: 'vendor.name', card: 'subtitle', cell: (b) => b.vendor?.name },
          { label: t('Date'), sort: 'date', cell: (b) => formatDate(b.date) },
          { label: t('Due Date'), sort: 'due_date', cell: (b) => formatDate(b.due_date) },
          {
            label: t('Status'), sort: 'status', card: 'badge', cell: (b) => (
              <div className="flex flex-wrap items-center gap-1">
                <PaymentStatus status={b.status} dueDate={b.due_date} />
                {b.is_opening && <Badge variant="outline">{t('Opening')}</Badge>}
              </div>
            ),
          },
          {
            label: t('Total'), sort: 'total', end: true, cell: (b) => (
              <>
                <DocumentAmount cents={b.total} currency={b.currency} base={b.base_total} />
                {b.tax > 0 && <span className="block text-xs text-muted-foreground">{t('incl. VAT {tax}', { tax: formatCents(b.tax) })}</span>}
              </>
            ),
          },
          { label: t('Paid amount'), end: true, cell: (b) => (b.paid_amount ? formatCents(b.paid_amount) : null) },
          { label: t('Returned'), end: true, cell: (b) => (b.credited_amount ? formatCents(b.credited_amount) : null) },
          { label: t('Balance Due'), sort: 'balance_due', end: true, cell: (b) => <span className="font-medium">{formatCents(b.balance_due, b.currency)}</span> },
        ]}
        actions={(b) => [
          b.status !== 'paid' && hasPermission('manage-vendors') && { icon: 'payments', label: t('Pay'), onSelect: () => openPayForm(b) },
        ]}
      />
    </div>
  );
}
