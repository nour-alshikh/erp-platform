'use client';

import { FormDialog } from '@/components/ui/dialog';
import { Presence } from '@/components/ui/presence';
import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { confirm } from '@/components/ui/confirm';
import { toast } from 'sonner';
import type { Voucher } from '@/lib/api/vouchers';
import { useAllocateVoucher, useCancelVoucher, useOpenDocuments, useVoucher } from '@/lib/hooks/useVouchers';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { formatCents, formatRate } from '@/lib/utils/money';
import { amountInArabic, amountInEnglish } from '@/lib/utils/words';
import { t } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { AllocationTable, allocatedTotal, toAllocations, type AmountInputs } from '@/components/accounting/AllocationTable';
import { methodLabel, voucherLabel } from '@/components/accounting/labels';
import { Field, apiError, today } from '@/components/forms';
import { StatusBadge } from '@/components/ui/status-badge';
import { PdfButton } from '@/components/PdfButton';
import { Button } from '@/components/ui/button';
import { DateField } from '@/components/ui/date-field';
import { Icon } from '@/components/ui/icon';
import { Card } from '@/components/ui/card';
import { DetailList } from '@/components/ui/detail-list';
import { AmountsSkeleton, DetailsSkeleton, PageSkeleton, PaperSkeleton, TextSkeleton } from '@/components/ui/skeletons';

export default function VoucherPage() {
  const { id } = useParams<{ id: string }>();
  const { data: voucher, isLoading } = useVoucher(Number(id));
  const { hasPermission } = usePermissions();
  const cancel = useCancelVoucher();

  if (isLoading) return (
    <PageSkeleton back title={null} actions={['w-20', 'w-24']} className="max-w-3xl">
      <PaperSkeleton signed>
        <Card className="space-y-1 bg-accent p-4"><TextSkeleton line="h-8" className="h-6 w-44" /><TextSkeleton className="w-64" /><TextSkeleton className="ms-auto w-56" /></Card>
        <DetailsSkeleton count={6} columns={2} />
        <AmountsSkeleton rows={2} title />
      </PaperSkeleton>
    </PageSkeleton>
  );
  if (!voucher) return <p className="text-destructive">{t('Voucher not found.')}</p>;

  const { back, path } = voucherLabel[voucher.type];
  const canEdit = hasPermission('manage-journals') && voucher.status === 'posted';

  async function handleCancel(v: Voucher) {
    if (!(await confirm({ title: t('Cancel {number}?', { number: v.number }), text: t('A reversing entry will be posted and any invoices or bills it paid will be unpaid again.'), action: t('Cancel voucher'), icon: 'block', danger: true }))) return;
    cancel.mutate(v.id, {
      onSuccess: () => toast.success(t('{number} cancelled', { number: v.number })),
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link href={path} className="text-sm text-muted-foreground hover:underline">{t(back)}</Link>
        <div className="flex gap-2">
          {canEdit && (
            <Button variant="danger" pending={cancel.isPending} onClick={() => handleCancel(voucher)}>
              <Icon name="block" />{t('Cancel voucher')}
            </Button>
          )}
          <PdfButton document={{ type: 'voucher', source_id: voucher.id }} />
          <Button variant="outline" onClick={() => window.print()}><Icon name="print" />{t('Print')}</Button>
        </div>
      </div>

      <VoucherPaper voucher={voucher} />

      <div className="flex gap-4 text-sm print:hidden">
        {voucher.journal_entry_id && (
          <Link className="font-medium text-brand underline-offset-4 hover:underline" href={`/accounting/journal-entries/${voucher.journal_entry_id}`}>{t('Journal entry')}</Link>
        )}
        {voucher.cancel_journal_entry_id && (
          <Link className="font-medium text-brand underline-offset-4 hover:underline" href={`/accounting/journal-entries/${voucher.cancel_journal_entry_id}`}>{t('Reversing entry')}</Link>
        )}
      </div>

      {canEdit && voucher.unallocated > 0 && <ApplyAdvance voucher={voucher} />}
    </div>
  );
}

/** The part that is printed. */
function VoucherPaper({ voucher }: { voucher: Voucher }) {
  const isReceipt = voucher.type === 'receipt';
  const own = voucher.company?.currency ?? '';
  const currency = voucher.currency ?? own;
  const details: [string, string | null | undefined][] = [
    [isReceipt ? t('Received from') : t('Paid to'), voucher.party?.name],
    [t('Account'), voucher.counter_account && `${voucher.counter_account.code} · ${voucher.counter_account.name}`],
    [t('Refund for return'), voucher.return_note?.number],
    [t('Exchange rate'), voucher.currency && formatRate(voucher.currency, voucher.exchange_rate, own)],
    [t('Value in {currency}', { currency: own }), voucher.currency && formatCents(voucher.base_amount, own)],
    [t('Method'), t(methodLabel[voucher.method])],
    [t('Reference'), voucher.reference],
    [isReceipt ? t('Paid into') : t('Paid from'), voucher.cash_account?.name],
    [t('Branch'), voucher.branch?.name],
    [t('Notes'), voucher.notes],
  ];

  return (
    <Card className="space-y-6 p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- a data URI, nothing for next/image to optimise */}
          {voucher.company?.logo && <img src={voucher.company.logo} alt="" className="max-h-16 max-w-32 object-contain" />}
          <div>
            <p className="text-lg font-bold">{voucher.company?.name}</p>
            <p className="text-sm text-muted-foreground whitespace-pre-line"><bdi>{voucher.company?.address}</bdi></p>
            {voucher.company?.tax_number && <p className="text-sm text-muted-foreground">{t('Tax No. {taxNumber}', { taxNumber: voucher.company.tax_number })}</p>}
          </div>
        </div>
        <div className="text-end">
          <h1 className="text-xl font-bold">{t(voucherLabel[voucher.type].paper)}</h1>
          <p className="font-mono">{voucher.number}</p>
          <p className="text-sm">{formatDate(voucher.date)}</p>
          {voucher.status === 'cancelled' && <StatusBadge status="cancelled">{t('Cancelled on {cancelledOn}', { cancelledOn: formatDate(voucher.cancelled_on) })}</StatusBadge>}
        </div>
      </div>

      <Card className="space-y-1 bg-accent p-4 text-accent-foreground">
        <p className="text-2xl font-bold">{formatCents(voucher.amount, currency)}</p>
        <p className="text-sm">{amountInEnglish(voucher.amount, currency)}</p>
        <p className="text-sm" dir="rtl">{amountInArabic(voucher.amount, currency)}</p>
      </Card>

      <DetailList items={details} columns={2} />

      {voucher.exchange_difference !== 0 && voucher.status === 'posted' && (
        <p className="text-sm text-muted-foreground print:hidden">
          {(voucher.exchange_difference > 0) === isReceipt
            ? t('Exchange gain: {amount}', { amount: formatCents(Math.abs(voucher.exchange_difference), own) })
            : t('Exchange loss: {amount}', { amount: formatCents(Math.abs(voucher.exchange_difference), own) })}
        </p>
      )}

      {(voucher.allocations.length > 0 || voucher.unallocated > 0) && (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-muted-foreground">
              <th className="py-1 text-start font-medium">{isReceipt ? t('Invoice') : t('Bill')}</th>
              <th className="py-1 text-end font-medium">{t('Amount')}</th>
            </tr>
          </thead>
          <tbody>
            {voucher.allocations.map((a) => (
              <tr key={a.id} className="border-b">
                <td className="py-1 font-mono">{a.number ?? '—'}</td>
                <td className="py-1 text-end">{formatCents(a.amount)}</td>
              </tr>
            ))}
            {voucher.unallocated > 0 && (
              <tr>
                <td className="py-1">{t('Advance')}</td>
                <td className="py-1 text-end">{formatCents(voucher.unallocated)}</td>
              </tr>
            )}
          </tbody>
        </table>
      )}

      <div className="grid grid-cols-2 gap-12 pt-12 text-sm text-center">
        <p className="border-t pt-2">{isReceipt ? t('Received by') : t('Approved by')}</p>
        <p className="border-t pt-2">{isReceipt ? t('Paid by') : t('Received by')}</p>
      </div>
    </Card>
  );
}

function ApplyAdvance({ voucher }: { voucher: Voucher }) {
  const { data: unpaid } = useOpenDocuments(voucher.party_type, voucher.party?.id ?? 0);
  const documents = unpaid?.filter((d) => d.currency === voucher.currency);
  const allocate = useAllocateVoucher();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(today());
  const [amounts, setAmounts] = useState<AmountInputs>({});

  if (!documents?.length) return null;
  const title = t('Apply the {amount} advance', { amount: formatCents(voucher.unallocated, voucher.currency) });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const allocations = toAllocations(amounts);
    if (!allocations.length || allocatedTotal(amounts) > voucher.unallocated) {
      toast.error(allocations.length ? t('The amounts are more than the advance left') : t('Enter an amount for at least one document'));
      return;
    }
    allocate.mutate({ id: voucher.id, date, allocations }, {
      onSuccess: () => { toast.success(t('Advance applied')); setAmounts({}); setOpen(false); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <>
      <Button className="print:hidden" onClick={() => setOpen(true)}><Icon name="link" />{title}</Button>
      <Presence>{open && (
      <FormDialog wide title={title} onSubmit={handleSubmit} onCancel={() => setOpen(false)} submitLabel={t('Apply')} pending={allocate.isPending}>
        <Field name="date" label={t('Date')} required>
          <DateField min={voucher.date} value={date} onChange={(e) => setDate(e.target.value)} required />
        </Field>
        <div className="sm:col-span-2">
          <AllocationTable documents={documents} available={voucher.unallocated} value={amounts} onChange={setAmounts} />
        </div>
      </FormDialog>
      )}</Presence>
    </>
  );
}
