'use client';

import { useState } from 'react';
import { useInvoices, useCancelInvoice, useConfirmInvoice, useCreatePayment } from '@/lib/hooks/useSales';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { useWarehouses } from '@/lib/hooks/useInventory';
import { t } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { warehouseChoices } from '@/components/returns/labels';
import { formatCents, toCents } from '@/lib/utils/money';
import { useRateOf } from '@/lib/hooks/useCurrencies';
import { DocumentAmount, RateField } from '@/components/CurrencyFields';
import { Button } from '@/components/ui/button';
import { Field, FormPanel, SelectField, apiError } from '@/components/forms';
import { Input } from '@/components/ui/input';
import { PaymentStatus } from '@/components/PaymentStatus';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { FilterSelect } from '@/components/lists';
import { useListState } from '@/lib/hooks/useList';
import type { VoucherMethod } from '@/lib/api/vouchers';
import { methodLabel } from '@/components/accounting/labels';
import { Icon } from '@/components/ui/icon';
import { Card } from '@/components/ui/card';
import { DataTable } from '@/components/DataTable';
import { usePdfAction } from '@/components/PdfButton';

export default function InvoicesPage() {
  const list = useListState('status', 'overdue', 'date_from', 'date_to');
  const invoices = useInvoices(list.filters);
  const { data: warehouses }            = useWarehouses();
  const { hasPermission } = usePermissions();
  const confirmMutation = useConfirmInvoice();
  const paymentMutation = useCreatePayment();
  const cancelMutation  = useCancelInvoice();
  const pdf = usePdfAction();
  const canManage = hasPermission('manage-invoices');
  const isIssued = (inv: { status: string; is_opening: boolean }) => ['unpaid', 'partial', 'paid'].includes(inv.status) && !inv.is_opening;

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
        <Card title={t('Confirm {invoiceNumber} — Select Warehouse for Stock Deduction', { invoiceNumber: confirming.invoice_number })}>
          <form onSubmit={handleConfirm} className="flex flex-wrap items-start gap-3">
            <Field name="warehouse_id" label={t('Warehouse')} required>
              <SelectField
                value={warehouseId}
                onChange={(e) => setWarehouseId(e.target.value)}
                required
              >
                <option value="">{t('Select warehouse…')}</option>
                {warehouses?.map((w: any) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </SelectField>
            </Field>
            <Field name="due_date" label={t('Due date')}>
              <Input
                type="date"
                min={confirming.date}
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-40"
              />
            </Field>
            <RateField currency={confirming.currency} value={rate} onChange={setRate} cents={confirming.total} className="w-52" />
            <Button type="submit" className="mt-6" disabled={!warehouseId} loading={confirmMutation.isPending}>
              <Icon name="task_alt" />{confirmMutation.isPending ? t('Confirming…') : t('Confirm')}
            </Button>
            <Button type="button" variant="ghost" className="mt-6" onClick={() => setConfirming(null)}><Icon name="close" />{t('Cancel')}</Button>
          </form>
        </Card>
      )}

      {cancelling && (
        <FormPanel title={t('Cancel {invoiceNumber}', { invoiceNumber: cancelling.invoice_number })} onSubmit={handleCancel} onCancel={() => setCancelling(null)}
          submitLabel={t('Yes, cancel invoice')} pending={cancelMutation.isPending}>
          <Field name="warehouse_id" label={t('Goods go back to')} required>
            <SelectField value={returnTo} onChange={(e) => setReturnTo(e.target.value)} required>
              <option value="">{t('Select warehouse…')}</option>
              {warehouseChoices(warehouses, cancelling.warehouse).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </SelectField>
          </Field>
          <p className="text-sm text-muted-foreground self-center">
            {t('The invoice and its cost are reversed, and the customer no longer owes {total}. Its sales order can be invoiced again.', { total: formatCents(cancelling.total, cancelling.currency) })}
          </p>
        </FormPanel>
      )}

      {/* Payment modal */}
      {payingInvoice && (
        <Card title={t('Record Payment — {invoiceNumber}', { invoiceNumber: payingInvoice.invoice_number })} className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {t('Balance due:')} <span className="font-semibold text-foreground">{formatCents(payingInvoice.balance_due, payingInvoice.currency)}</span>
          </p>
          <form onSubmit={handlePayment} className="flex flex-wrap items-start gap-3">
            <Field name="amount" label={t('Amount')} required>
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
            </Field>
            <RateField currency={payingInvoice.currency} value={rate} onChange={setRate} cents={toCents(payAmount || '0')} className="w-52" />
            <Field name="method" label={t('Method')}>
              <SelectField
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as VoucherMethod)}
              >
                {(Object.keys(methodLabel) as VoucherMethod[]).map((m) => <option key={m} value={m}>{t(methodLabel[m])}</option>)}
              </SelectField>
            </Field>
            {payMethod !== 'cash' && (
              <Field name="reference" label={t('Reference')}>
                <Input value={payReference} maxLength={100} onChange={(e) => setPayReference(e.target.value)} placeholder={t('Cheque or transfer no.')} className="w-48" />
              </Field>
            )}
            <Button type="submit" className="mt-6" loading={paymentMutation.isPending}>
              <Icon name="payments" />{paymentMutation.isPending ? t('Saving…') : t('Record Payment')}
            </Button>
            <Button type="button" variant="ghost" className="mt-6" onClick={() => setPayingInvoice(null)}><Icon name="close" />{t('Cancel')}</Button>
          </form>
        </Card>
      )}

      <DataTable
        list={list} query={invoices} dates exportName="invoices" placeholder={t('Number or customer')}
        empty={t('No invoices yet.')}
        filters={<>
          <FilterSelect list={list} name="status" all={t('All statuses')} values={['draft', 'unpaid', 'partial', 'paid', 'cancelled']} />
          <FilterSelect list={list} name="overdue" all={t('Any due date')} options={[{ value: 1, label: t('Overdue') }]} />
        </>}
        columns={[
          { label: t('Invoice #'), sort: 'invoice_number', cell: (inv) => <span className="font-medium">{inv.invoice_number}</span> },
          { label: t('Customer'), sort: 'customer.name', card: 'subtitle', cell: (inv) => inv.customer?.name },
          { label: t('Date'), sort: 'date', cell: (inv) => formatDate(inv.date) },
          { label: t('Due'), sort: 'due_date', cell: (inv) => formatDate(inv.due_date) },
          {
            label: t('Status'), sort: 'status', card: 'badge', cell: (inv) => (
              <div className="flex flex-wrap items-center gap-1">
                <PaymentStatus status={inv.status} dueDate={inv.due_date} />
                {inv.is_opening && <Badge variant="outline">{t('Opening')}</Badge>}
              </div>
            ),
          },
          {
            label: t('Total'), sort: 'total', end: true, cell: (inv) => (
              <>
                <DocumentAmount cents={inv.total} currency={inv.currency} base={inv.base_total} />
                {inv.tax > 0 && <span className="block text-xs text-muted-foreground">{t('incl. VAT {tax}', { tax: formatCents(inv.tax) })}</span>}
                {inv.credited_amount > 0 && <span className="block text-xs text-muted-foreground">{t('returned {creditedAmount}', { creditedAmount: formatCents(inv.credited_amount, inv.currency) })}</span>}
              </>
            ),
          },
          { label: t('Balance Due'), sort: 'balance_due', end: true, cell: (inv) => inv.balance_due > 0 && <span className="font-semibold text-destructive">{formatCents(inv.balance_due, inv.currency)}</span> },
        ]}
        actions={(inv) => [
          canManage && inv.status === 'draft' && { icon: 'task_alt', label: t('Confirm'), onSelect: () => { setConfirming(inv); setDueDate(inv.due_date ?? ''); setPayingInvoice(null); setRate(String(inv.exchange_rate)); } },
          canManage && ['unpaid', 'partial'].includes(inv.status) && { icon: 'payments', label: t('Pay'), onSelect: () => { setPayingInvoice(inv); setPayAmount(String(inv.balance_due / 100)); setConfirming(null); setRate(rateOf(inv.currency)); } },
          pdf({ type: 'invoice', source_id: inv.id }),
          canManage && isIssued(inv) && { icon: 'assignment_return', label: t('Return'), href: `/sales/returns/new?invoice_id=${inv.id}` },
          canManage && isIssued(inv) && !inv.paid_amount && !inv.credited_amount && { icon: 'block', label: t('Cancel the invoice'), danger: true, onSelect: () => { setCancelling(inv); setReturnTo(String(inv.warehouse?.id ?? '')); } },
        ]}
      />
    </div>
  );
}
