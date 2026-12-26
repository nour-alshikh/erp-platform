'use client';

import { FormDialog } from '@/components/ui/dialog';
import { Presence } from '@/components/ui/presence';
import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { confirm } from '@/components/ui/confirm';
import { toast } from 'sonner';
import type { ReturnModule, ReturnNote } from '@/lib/api/returns';
import type { VoucherMethod } from '@/lib/api/vouchers';
import { useAllocateReturn, useCancelReturn, useRefundReturn, useReturn, useReturnOpenDocuments } from '@/lib/hooks/useReturns';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { formatCents, formatRate, toCents, formatNumber } from '@/lib/utils/money';
import { t } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { AllocationTable, allocatedTotal, toAllocations, type AmountInputs } from '@/components/accounting/AllocationTable';
import { methodLabel } from '@/components/accounting/labels';
import { MoneyInput, RateField } from '@/components/CurrencyFields';
import { useRateOf } from '@/lib/hooks/useCurrencies';
import { Field, SelectField, apiError, today } from '@/components/forms';
import { StatusBadge } from '@/components/ui/status-badge';
import { Button } from '@/components/ui/button';
import { DateField } from '@/components/ui/date-field';
import { Input } from '@/components/ui/input';
import { returnLabel } from './labels';
import { Icon } from '@/components/ui/icon';
import { Card } from '@/components/ui/card';
import { DetailList } from '@/components/ui/detail-list';
import { AmountsSkeleton, DetailsSkeleton, PageSkeleton, PaperSkeleton } from '@/components/ui/skeletons';

export function ReturnDetails({ module }: { module: ReturnModule }) {
  const { id } = useParams<{ id: string }>();
  const label = returnLabel[module];
  const { data: note, isLoading } = useReturn(module, Number(id));
  const { hasPermission } = usePermissions();
  const cancel = useCancelReturn(module, Number(id));

  if (isLoading) return (
    <PageSkeleton back title={null} actions={['w-36', 'w-24']} className="max-w-3xl">
      <PaperSkeleton>
        <DetailsSkeleton count={4} columns={2} />
        <AmountsSkeleton rows={4} title />
      </PaperSkeleton>
    </PageSkeleton>
  );
  if (!note) return <p className="text-destructive">{t('Return not found.')}</p>;

  async function handleCancel(number: string) {
    if (!(await confirm({ title: t('Cancel {number}?', { number }), text: t(label.cancelHint), action: t('Cancel return'), icon: 'block', danger: true }))) return;
    cancel.mutate(undefined, {
      onSuccess: () => toast.success(t('{number} cancelled', { number })),
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link href={label.path} className="text-sm text-muted-foreground hover:underline">{t(label.back)}</Link>
        <div className="flex gap-2">
          {!note.cancelled_on && hasPermission(label.permission) && (
            <Button variant="danger" pending={cancel.isPending} onClick={() => handleCancel(note.number)}>
              <Icon name="block" />{t('Cancel return')}
            </Button>
          )}
          <Button variant="outline" onClick={() => window.print()}><Icon name="print" />{t('Print')}</Button>
        </div>
      </div>

      <ReturnPaper module={module} note={note} />

      {note.journal_entry_id && hasPermission('view-accounting') && (
        <p className="text-sm print:hidden">
          <Link className="font-medium text-brand underline-offset-4 hover:underline" href={`/accounting/journal-entries/${note.journal_entry_id}`}>{t('Journal entry')}</Link>
        </p>
      )}

      {note.remaining > 0 && hasPermission(label.permission) && <UseCredit key={note.remaining} module={module} note={note} />}
    </div>
  );
}

/** The part that is printed. */
function ReturnPaper({ module, note }: { module: ReturnModule; note: ReturnNote }) {
  const label = returnLabel[module];
  const { hasPermission } = usePermissions();
  const canOpenVouchers = hasPermission('view-accounting');

  return (
    <Card className="space-y-6 p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- a data URI, nothing for next/image to optimise */}
          {note.company?.logo && <img src={note.company.logo} alt="" className="max-h-16 max-w-32 object-contain" />}
          <div>
            <p className="text-lg font-bold">{note.company?.name}</p>
            <p className="text-sm text-muted-foreground whitespace-pre-line"><bdi>{note.company?.address}</bdi></p>
            {note.company?.tax_number && <p className="text-sm text-muted-foreground">{t('Tax No. {taxNumber}', { taxNumber: note.company.tax_number })}</p>}
          </div>
        </div>
        <div className="text-end">
          <h1 className="text-xl font-bold">{t(label.paper)}</h1>
          <p className="font-mono">{note.number}</p>
          <p className="text-sm">{formatDate(note.date)}</p>
          {note.cancelled_on && <StatusBadge status="cancelled">{t('Cancelled on {cancelledOn}', { cancelledOn: formatDate(note.cancelled_on) })}</StatusBadge>}
        </div>
      </div>

      <DetailList columns={2} items={[
        [t(label.party), note.party?.name ?? '—'],
        [t(label.document), <span key="document" className="font-mono">{note.document_number}</span>],
        [t('Warehouse'), note.warehouse?.name ?? '—'],
        [t('Exchange rate'), note.currency && <bdi>{formatRate(note.currency, note.exchange_rate, note.company?.currency)}</bdi>],
        [t('Notes'), note.notes],
      ]} />

      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-muted-foreground">
            <th className="py-1 text-start font-medium">{t('Product')}</th>
            <th className="py-1 text-end font-medium">{t('Quantity')}</th>
            <th className="py-1 text-end font-medium">{t('Amount')}</th>
          </tr>
        </thead>
        <tbody>
          {note.lines?.map((l) => (
            <tr key={l.id} className="border-b">
              <td className="py-1"><bdi>{l.product?.name ?? '—'}</bdi></td>
              <td className="py-1 text-end">{formatNumber(l.qty)}</td>
              <td className="py-1 text-end">{formatCents(l.total)}</td>
            </tr>
          ))}
          {note.tax > 0 && (
            <tr>
              <td className="py-1" colSpan={2}>{t('VAT')}</td>
              <td className="py-1 text-end">{formatCents(note.tax)}</td>
            </tr>
          )}
          <tr className="font-bold">
            <td className="py-2" colSpan={2}>{t('Total')}</td>
            <td className="py-2 text-end">{formatCents(note.total, note.currency ?? note.company?.currency)}</td>
          </tr>
        </tbody>
      </table>

      <div className="text-sm space-y-1">
        {note.applied_amount > 0 && <Row label={t('Taken off {documentNumber}', { documentNumber: note.document_number })} amount={note.applied_amount} />}
        {note.allocations?.map((a) => <Row key={a.id} label={t('Used on {number}', { number: a.number ?? '—' })} amount={a.amount} />)}
        {note.refunds?.map((r) => (
          <Row key={r.voucher_id} amount={r.amount} label={(
            <>{t('Paid back on')} {formatDate(r.date)} — {canOpenVouchers
              ? <Link href={`/accounting/vouchers/${r.voucher_id}`} className="font-medium text-brand underline-offset-4 hover:underline">{r.number}</Link>
              : r.number}</>
          )} />
        ))}
        {note.remaining > 0 && <div className="font-semibold"><Row label={t('Credit left')} amount={note.remaining} /></div>}
      </div>
    </Card>
  );
}

function Row({ label, amount }: { label: React.ReactNode; amount: number }) {
  return <p className="flex justify-between gap-4"><span>{label}</span><span>{formatCents(amount)}</span></p>;
}

/** The document was already paid, so the credit goes to another one or is paid back. Keyed by the credit left, so the forms never show an old amount. */
function UseCredit({ module, note }: { module: ReturnModule; note: ReturnNote }) {
  const label = returnLabel[module];
  const [action, setAction] = useState<'apply' | 'refund' | null>(null);
  const { data: documents } = useReturnOpenDocuments(module, note.id);
  const close = () => setAction(null);

  return (
    <div className="print:hidden space-y-4">
      <div className="flex flex-wrap gap-2">
        {!!documents?.length && <Button onClick={() => setAction('apply')}><Icon name="account_balance_wallet" />{t(label.useCredit, { amount: formatCents(note.remaining, note.currency) })}</Button>}
        <Button variant="outline" onClick={() => setAction('refund')}><Icon name="payments" />{t(label.refund)}</Button>
      </div>
      <Presence>{action === 'apply' && documents && <ApplyForm module={module} note={note} documents={documents} onClose={close} />}</Presence>
      <Presence>{action === 'refund' && <RefundForm module={module} note={note} onClose={close} />}</Presence>
    </div>
  );
}

function ApplyForm({ module, note, documents, onClose }: {
  module: ReturnModule; note: ReturnNote; documents: Parameters<typeof AllocationTable>[0]['documents']; onClose: () => void;
}) {
  const allocate = useAllocateReturn(module, note.id);
  const [date, setDate] = useState(today());
  const [amounts, setAmounts] = useState<AmountInputs>({});

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const allocations = toAllocations(amounts);
    if (!allocations.length || allocatedTotal(amounts) > note.remaining) {
      toast.error(allocations.length ? t('The amounts are more than the credit left') : t('Enter an amount for at least one document'));
      return;
    }
    allocate.mutate({ date, allocations }, {
      onSuccess: () => { toast.success(t('Credit used')); onClose(); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <FormDialog title={t('Use the {remaining} credit', { remaining: formatCents(note.remaining, note.currency) })} onSubmit={handleSubmit} onCancel={onClose} submitLabel={t('Apply')} pending={allocate.isPending}>
      <Field name="date" label={t('Date')} required>
        <DateField min={note.date} value={date} onChange={(e) => setDate(e.target.value)} required />
      </Field>
      <div className="sm:col-span-2">
        <AllocationTable documents={documents} available={note.remaining} value={amounts} onChange={setAmounts} />
      </div>
    </FormDialog>
  );
}

function RefundForm({ module, note, onClose }: { module: ReturnModule; note: ReturnNote; onClose: () => void }) {
  const label = returnLabel[module];
  const refund = useRefundReturn(module, note.id);
  const [date, setDate] = useState(today());
  const [amount, setAmount] = useState(String(note.remaining / 100));
  const [method, setMethod] = useState<VoucherMethod>('cash');
  const [reference, setReference] = useState('');
  const rateOf = useRateOf();
  const [typedRate, setRate] = useState<string | null>(null);
  const rate = typedRate ?? rateOf(note.currency);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    refund.mutate({ date, amount: toCents(amount), exchange_rate: note.currency ? Number(rate) : undefined, method, reference: reference || undefined }, {
      onSuccess: (voucher) => { toast.success(t('{number} saved', { number: voucher.number })); onClose(); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <FormDialog title={t(label.refund)} onSubmit={handleSubmit} onCancel={onClose} submitLabel={t('Save voucher')} pending={refund.isPending}>
      <Field name="amount" label={t('Amount')} required hint={t(label.refundHint)}>
        <MoneyInput currency={note.currency} min="0.01" max={note.remaining / 100} value={amount} onChange={(e) => setAmount(e.target.value)} required />
      </Field>
      <RateField currency={note.currency} value={rate} onChange={setRate} cents={toCents(amount || '0')} />
      <Field name="date" label={t('Date')} required>
        <DateField min={note.date} value={date} onChange={(e) => setDate(e.target.value)} required />
      </Field>
      <Field name="method" label={t('Method')} required hint={t('Cash uses 1010 Cash; anything else uses 1015 Bank')}>
        <SelectField value={method} onChange={(e) => setMethod(e.target.value as VoucherMethod)}>
          {(Object.keys(methodLabel) as VoucherMethod[]).map((m) => <option key={m} value={m}>{t(methodLabel[m])}</option>)}
        </SelectField>
      </Field>
      {method !== 'cash' && (
        <Field name="reference" label={t('Reference')} hint={t('Cheque or transfer number')}>
          <Input value={reference} maxLength={100} onChange={(e) => setReference(e.target.value)} />
        </Field>
      )}
    </FormDialog>
  );
}
