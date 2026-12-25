'use client';

import { useState } from 'react';
import { useVendorBills, usePayBill } from '@/lib/hooks/usePurchasing';
import { formatCents, toCents } from '@/lib/utils/money';
import { useRateOf } from '@/lib/hooks/useCurrencies';
import { DocumentAmount, RateField } from '@/components/CurrencyFields';
import { t, term } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { Button } from '@/components/ui/button';
import { PermissionGate } from '@/components/layout/PermissionGate';
import { Badge } from '@/components/ui/badge';
import { NativeSelect, apiError } from '@/components/forms';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { toast } from 'sonner';
import { FilterSelect, ListFilters, ListPager } from '@/components/lists';
import { useListState, type ListState } from '@/lib/hooks/useList';
import type { VoucherMethod } from '@/lib/api/vouchers';
import { methodLabel } from '@/components/accounting/labels';

const statusVariant: Record<string, 'default' | 'secondary' | 'destructive'> = {
  unpaid:  'destructive',
  partial: 'default',
  paid:    'secondary',
};

/** "Overdue" and "due soon" are two filters of the API, but one choice here. */
function DueFilter({ list }: { list: ListState }) {
  const value = list.filters.overdue ? 'overdue' : list.filters.due_within ?? '';

  return (
    <NativeSelect className="w-auto" aria-label={t('Any due date')} value={value}
      onChange={(e) => list.set({ overdue: e.target.value === 'overdue' ? '1' : '', due_within: e.target.value === 'overdue' ? '' : e.target.value })}>
      <option value="">{t('Any due date')}</option>
      <option value="overdue">{t('Overdue')}</option>
      <option value="7">{t('Due in 7 days or overdue')}</option>
      <option value="30">{t('Due in 30 days or overdue')}</option>
    </NativeSelect>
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
      date:   new Date().toISOString().slice(0, 10),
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
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t('Vendor Bills')}</h1>
      </div>

      {payForm && (
        <div className="fixed inset-0 m-0 bg-black/50 flex items-center justify-center z-50">
          <form
            onSubmit={handlePay}
            className="bg-background border rounded-xl p-6 w-96 space-y-4 shadow-xl"
          >
            <h2 className="text-lg font-semibold">{t('Record Payment')}</h2>
            <div>
              <label className="text-sm font-medium mb-1 block">{t('Amount')}{payForm.currency && ` (${payForm.currency})`}</label>
              <Input
                type="number"
                min="0.01"
                step="0.01"
                value={payForm.amount}
                onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                required
              />
            </div>
            <RateField currency={payForm.currency} value={payForm.rate} onChange={(rate) => setPayForm({ ...payForm, rate })} cents={toCents(payForm.amount || '0')} />
            <div>
              <label className="text-sm font-medium mb-1 block">{t('Date')}</label>
              <Input
                type="date"
                value={payForm.date}
                onChange={(e) => setPayForm({ ...payForm, date: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">{t('Method')}</label>
              <select
                className="w-full border rounded-md px-3 py-2 text-sm bg-background"
                value={payForm.method}
                onChange={(e) => setPayForm({ ...payForm, method: e.target.value as PayForm['method'] })}
              >
                {(Object.keys(methodLabel) as VoucherMethod[]).map((m) => <option key={m} value={m}>{t(methodLabel[m])}</option>)}
              </select>
            </div>
            {payForm.method !== 'cash' && (
              <div>
                <label className="text-sm font-medium mb-1 block">{t('Reference')}</label>
                <Input value={payForm.reference} maxLength={100} placeholder={t('Cheque or transfer number')} onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })} />
              </div>
            )}
            <div className="flex gap-3">
              <Button type="submit" disabled={payMutation.isPending}>
                {payMutation.isPending ? t('Processing…') : t('Record Payment')}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setPayForm(null)}>
                {t('Cancel')}
              </Button>
            </div>
          </form>
        </div>
      )}

      <ListFilters list={list} dates exportName="bills" placeholder={t('Number or vendor')}>
        <FilterSelect list={list} name="status" all={t('All statuses')} values={['unpaid', 'partial', 'paid']} />
        <DueFilter list={list} />
      </ListFilters>

      {bills.isLoading ? (
        <p className="text-muted-foreground">{t('Loading…')}</p>
      ) : (
        <div className="border rounded-lg overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Bill #')}</TableHead>
                <TableHead>{t('Vendor')}</TableHead>
                <TableHead>{t('Date')}</TableHead>
                <TableHead>{t('Due Date')}</TableHead>
                <TableHead>{t('Status')}</TableHead>
                <TableHead className="text-end">{t('Total')}</TableHead>
                <TableHead className="text-end">{t('Paid')}</TableHead>
                <TableHead className="text-end">{t('Returned')}</TableHead>
                <TableHead className="text-end">{t('Balance Due')}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {bills.data?.data.length ? (
                bills.data.data.map((b: any) => (
                  <TableRow key={b.id}>
                    <TableCell className="font-medium">{b.bill_number ?? `BILL-${b.id}`}</TableCell>
                    <TableCell>{b.vendor?.name ?? '—'}</TableCell>
                    <TableCell>{formatDate(b.date)}</TableCell>
                    <TableCell>{formatDate(b.due_date)}</TableCell>
                    <TableCell>
                      <Badge variant={statusVariant[b.status] ?? 'secondary'}>
                        {term(b.status)}
                      </Badge>
                      {b.is_opening && <Badge variant="outline" className="ms-1">{t('Opening')}</Badge>}
                    </TableCell>
                    <TableCell className="text-end">
                      <DocumentAmount cents={b.total} currency={b.currency} base={b.base_total} />
                      {b.tax > 0 && <span className="block text-xs text-muted-foreground">{t('incl. VAT {tax}', { tax: formatCents(b.tax) })}</span>}
                    </TableCell>
                    <TableCell className="text-end">{formatCents(b.paid_amount)}</TableCell>
                    <TableCell className="text-end">{b.credited_amount ? formatCents(b.credited_amount) : '—'}</TableCell>
                    <TableCell className="text-end font-medium">{formatCents(b.balance_due, b.currency)}</TableCell>
                    <TableCell className="text-end">
                      {b.status !== 'paid' && (
                        <PermissionGate permission="manage-vendors">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openPayForm(b)}
                          >
                            {t('Pay')}
                          </Button>
                        </PermissionGate>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={10} className="text-center text-muted-foreground py-8">
                    {list.filtered ? t('Nothing matches the filters.') : t('No vendor bills found.')}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}
      <ListPager list={list} query={bills} />
    </div>
  );
}
