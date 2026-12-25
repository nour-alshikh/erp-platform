'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useInvoices, useCancelInvoice, useConfirmInvoice, useCreatePayment } from '@/lib/hooks/useSales';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { useWarehouses } from '@/lib/hooks/useInventory';
import { t, term } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { warehouseChoices } from '@/components/returns/labels';
import { formatCents, toCents } from '@/lib/utils/money';
import { useRateOf } from '@/lib/hooks/useCurrencies';
import { DocumentAmount, RateField } from '@/components/CurrencyFields';
import { PdfButton } from '@/components/PdfButton';
import { Button, buttonVariants } from '@/components/ui/button';
import { Field, FormPanel, NativeSelect, apiError } from '@/components/forms';
import { PermissionGate } from '@/components/layout/PermissionGate';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { toast } from 'sonner';
import { FilterSelect, ListFilters, ListPager } from '@/components/lists';
import { useListState } from '@/lib/hooks/useList';
import type { VoucherMethod } from '@/lib/api/vouchers';
import { methodLabel } from '@/components/accounting/labels';

const statusVariant: Record<string, 'default' | 'secondary' | 'outline' | 'destructive'> = {
  draft:   'outline',
  unpaid:  'destructive',
  partial: 'secondary',
  paid:    'default',
  cancelled: 'outline',
};

export default function InvoicesPage() {
  const list = useListState('status', 'overdue', 'date_from', 'date_to');
  const invoices = useInvoices(list.filters);
  const { data: warehouses }            = useWarehouses();
  const { hasPermission } = usePermissions();
  const confirmMutation = useConfirmInvoice();
  const paymentMutation = useCreatePayment();
  const cancelMutation  = useCancelInvoice();

  const [confirming,    setConfirming]    = useState<any>(null);
  const [cancelling,    setCancelling]    = useState<any>(null);
  const [returnTo,      setReturnTo]      = useState('');
  const [dueDate,       setDueDate]       = useState('');
  const [warehouseId,   setWarehouseId]   = useState('');
  const [payingInvoice, setPayingInvoice] = useState<any>(null);
  const [payAmount,     setPayAmount]     = useState('');
  const [payMethod,     setPayMethod]     = useState<VoucherMethod>('cash');
  const [payReference,  setPayReference]  = useState('');
  const [rate,          setRate]          = useState(''); // of the open form
  const rateOf = useRateOf();

  function handleConfirm(e: React.FormEvent) {
    e.preventDefault();
    confirmInvoice(false);
  }

  function confirmInvoice(override: boolean) {
    if (!confirming || !warehouseId) return;
    confirmMutation.mutate(
      { id: confirming.id, data: { warehouse_id: parseInt(warehouseId), due_date: dueDate || undefined, exchange_rate: confirming.currency ? Number(rate) : undefined, override_credit_limit: override || undefined } },
      {
        onSuccess: () => {
          toast.success(t('Invoice confirmed — stock deducted'));
          setConfirming(null);
          setWarehouseId('');
        },
        onError: (e: any) => {
          const overLimit = e?.response?.data?.errors?.credit_limit?.[0];
          if (!overLimit || !hasPermission('override-credit-limit')) toast.error(apiError(e));
          else if (confirm(`${overLimit}\n\n${t('Confirm the invoice anyway?')}`)) confirmInvoice(true);
        },
      },
    );
  }

  function handleCancel(e: React.FormEvent) {
    e.preventDefault();
    cancelMutation.mutate({ id: cancelling.id, warehouseId: Number(returnTo) }, {
      onSuccess: () => { toast.success(t('{invoiceNumber} cancelled — goods are back in stock', { invoiceNumber: cancelling.invoice_number })); setCancelling(null); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  function handlePayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payingInvoice) return;
    paymentMutation.mutate(
      { invoice_id: payingInvoice.id, amount: toCents(payAmount), exchange_rate: payingInvoice.currency ? Number(rate) : undefined, method: payMethod, reference: payReference || undefined },
      {
        onSuccess: (voucher) => {
          toast.success(t('Payment recorded: {number}', { number: voucher.number }));
          setPayReference('');
          setPayingInvoice(null);
          setPayAmount('');
        },
        onError: (e: any) => toast.error(apiError(e, t('Failed'))),
      },
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t('Invoices')}</h1>

      {/* Confirm invoice modal */}
      {confirming && (
        <div className="border rounded-xl p-6 bg-muted/20 space-y-3">
          <h2 className="font-semibold">{t('Confirm {invoiceNumber} — Select Warehouse for Stock Deduction', { invoiceNumber: confirming.invoice_number })}</h2>
          <form onSubmit={handleConfirm} className="flex flex-wrap items-start gap-3">
            <div>
              <label className="text-sm font-medium mb-1 block">{t('Warehouse *')}</label>
              <select
                className="border rounded-md px-3 py-2 text-sm bg-background"
                value={warehouseId}
                onChange={(e) => setWarehouseId(e.target.value)}
                required
              >
                <option value="">{t('Select warehouse…')}</option>
                {warehouses?.map((w: any) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">{t('Due date')}</label>
              <Input
                type="date"
                min={confirming.date}
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-40"
              />
            </div>
            <RateField currency={confirming.currency} value={rate} onChange={setRate} cents={confirming.total} className="w-52" />
            <Button type="submit" className="mt-6" disabled={!warehouseId || confirmMutation.isPending}>
              {confirmMutation.isPending ? t('Confirming…') : t('Confirm')}
            </Button>
            <Button type="button" variant="ghost" className="mt-6" onClick={() => setConfirming(null)}>{t('Cancel')}</Button>
          </form>
        </div>
      )}

      {cancelling && (
        <FormPanel title={t('Cancel {invoiceNumber}', { invoiceNumber: cancelling.invoice_number })} onSubmit={handleCancel} onCancel={() => setCancelling(null)}
          submitLabel={t('Yes, cancel invoice')} pending={cancelMutation.isPending}>
          <Field label={t('Goods go back to')} required>
            <NativeSelect value={returnTo} onChange={(e) => setReturnTo(e.target.value)} required>
              <option value="">{t('Select warehouse…')}</option>
              {warehouseChoices(warehouses, cancelling.warehouse).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </NativeSelect>
          </Field>
          <p className="text-sm text-muted-foreground self-center">
            {t('The invoice and its cost are reversed, and the customer no longer owes {total}. Its sales order can be invoiced again.', { total: formatCents(cancelling.total, cancelling.currency) })}
          </p>
        </FormPanel>
      )}

      {/* Payment modal */}
      {payingInvoice && (
        <div className="border rounded-xl p-6 bg-muted/20 space-y-3">
          <h2 className="font-semibold">{t('Record Payment — {invoiceNumber}', { invoiceNumber: payingInvoice.invoice_number })}</h2>
          <p className="text-sm text-muted-foreground">
            {t('Balance due:')} <span className="font-semibold text-foreground">{formatCents(payingInvoice.balance_due, payingInvoice.currency)}</span>
          </p>
          <form onSubmit={handlePayment} className="flex flex-wrap items-start gap-3">
            <div>
              <label className="text-sm font-medium mb-1 block">{t('Amount *')}</label>
              <Input
                type="number"
                min="0.01"
                step="0.01"
                max={payingInvoice.balance_due / 100}
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                placeholder={String(payingInvoice.balance_due / 100)}
                className="w-40"
                required
              />
            </div>
            <RateField currency={payingInvoice.currency} value={rate} onChange={setRate} cents={toCents(payAmount || '0')} className="w-52" />
            <div>
              <label className="text-sm font-medium mb-1 block">{t('Method')}</label>
              <select
                className="border rounded-md px-3 py-2 text-sm bg-background"
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as VoucherMethod)}
              >
                {(Object.keys(methodLabel) as VoucherMethod[]).map((m) => <option key={m} value={m}>{t(methodLabel[m])}</option>)}
              </select>
            </div>
            {payMethod !== 'cash' && (
              <div>
                <label className="text-sm font-medium mb-1 block">{t('Reference')}</label>
                <Input value={payReference} maxLength={100} onChange={(e) => setPayReference(e.target.value)} placeholder={t('Cheque or transfer no.')} className="w-48" />
              </div>
            )}
            <Button type="submit" className="mt-6" disabled={paymentMutation.isPending}>
              {paymentMutation.isPending ? t('Saving…') : t('Record Payment')}
            </Button>
            <Button type="button" variant="ghost" className="mt-6" onClick={() => setPayingInvoice(null)}>{t('Cancel')}</Button>
          </form>
        </div>
      )}

      <ListFilters list={list} dates exportName="invoices" placeholder={t('Number or customer')}>
        <FilterSelect list={list} name="status" all={t('All statuses')} values={['draft', 'unpaid', 'partial', 'paid', 'cancelled']} />
        <FilterSelect list={list} name="overdue" all={t('Any due date')} options={[{ value: 1, label: t('Overdue') }]} />
      </ListFilters>

      {invoices.isLoading ? (
        <p className="text-muted-foreground">{t('Loading…')}</p>
      ) : (
        <div className="border rounded-lg overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Invoice #')}</TableHead>
                <TableHead>{t('Customer')}</TableHead>
                <TableHead>{t('Date')}</TableHead>
                <TableHead>{t('Due')}</TableHead>
                <TableHead>{t('Status')}</TableHead>
                <TableHead className="text-end">{t('Total')}</TableHead>
                <TableHead className="text-end">{t('Balance Due')}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {invoices.data?.data.length ? invoices.data.data.map((inv: any) => (
                <TableRow key={inv.id}>
                  <TableCell className="font-mono text-sm">{inv.invoice_number}</TableCell>
                  <TableCell className="font-medium">{inv.customer?.name ?? '—'}</TableCell>
                  <TableCell className="text-sm">{formatDate(inv.date)}</TableCell>
                  <TableCell className="text-sm">{formatDate(inv.due_date)}</TableCell>
                  <TableCell>
                    <Badge variant={statusVariant[inv.status] ?? 'secondary'}>{term(inv.status)}</Badge>
                    {inv.credited_amount > 0 && <Badge variant="outline" className="ms-1">{t('returned {creditedAmount}', { creditedAmount: formatCents(inv.credited_amount, inv.currency) })}</Badge>}
                    {inv.is_opening && <Badge variant="outline" className="ms-1">{t('Opening')}</Badge>}
                  </TableCell>
                  <TableCell className="text-end">
                    <DocumentAmount cents={inv.total} currency={inv.currency} base={inv.base_total} />
                    {inv.tax > 0 && <span className="block text-xs text-muted-foreground">{t('incl. VAT {tax}', { tax: formatCents(inv.tax) })}</span>}
                  </TableCell>
                  <TableCell className="text-end font-semibold">
                    {inv.balance_due > 0
                      ? <span className="text-destructive">{formatCents(inv.balance_due, inv.currency)}</span>
                      : <span className="text-green-600">—</span>}
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <PdfButton size="sm" variant="ghost" document={{ type: 'invoice', source_id: inv.id }} />
                      {inv.status === 'draft' && (
                        <PermissionGate permission="manage-invoices">
                          <Button size="sm" variant="outline" onClick={() => { setConfirming(inv); setDueDate(inv.due_date ?? ''); setPayingInvoice(null); setRate(String(inv.exchange_rate)); }}>
                            {t('Confirm')}
                          </Button>
                        </PermissionGate>
                      )}
                      {['unpaid', 'partial'].includes(inv.status) && (
                        <PermissionGate permission="manage-invoices">
                          <Button
                            size="sm"
                            variant="default"
                            onClick={() => { setPayingInvoice(inv); setPayAmount(String(inv.balance_due / 100)); setConfirming(null); setRate(rateOf(inv.currency)); }}
                          >
                            {t('Pay')}
                          </Button>
                        </PermissionGate>
                      )}
                      {['unpaid', 'partial', 'paid'].includes(inv.status) && !inv.is_opening && (
                        <PermissionGate permission="manage-invoices">
                          <Link href={`/sales/returns/new?invoice_id=${inv.id}`} className={buttonVariants({ size: 'sm', variant: 'outline' })}>
                            {t('Return')}
                          </Link>
                          {!inv.paid_amount && !inv.credited_amount && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-destructive hover:text-destructive"
                              onClick={() => { setCancelling(inv); setReturnTo(String(inv.warehouse?.id ?? '')); }}
                            >
                              {t('Cancel')}
                            </Button>
                          )}
                        </PermissionGate>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              )) : (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-muted-foreground py-8">
                    {list.filtered ? t('Nothing matches the filters.') : t('No invoices yet.')}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}
      <ListPager list={list} query={invoices} />
    </div>
  );
}
