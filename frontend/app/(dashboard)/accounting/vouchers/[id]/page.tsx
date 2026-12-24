'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { toast } from 'sonner';
import type { Voucher } from '@/lib/api/vouchers';
import { useAllocateVoucher, useCancelVoucher, useOpenDocuments, useVoucher } from '@/lib/hooks/useVouchers';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { formatCents } from '@/lib/utils/money';
import { amountInArabic, amountInEnglish } from '@/lib/utils/words';
import { AllocationTable, allocatedTotal, toAllocations, type AmountInputs } from '@/components/accounting/AllocationTable';
import { methodLabel, voucherLabel } from '@/components/accounting/labels';
import { Field, FormPanel, apiError, today } from '@/components/forms';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export default function VoucherPage() {
  const { id } = useParams<{ id: string }>();
  const { data: voucher, isLoading } = useVoucher(Number(id));
  const { hasPermission } = usePermissions();
  const cancel = useCancelVoucher();

  if (isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (!voucher) return <p className="text-destructive">Voucher not found.</p>;

  const { many, path } = voucherLabel[voucher.type];
  const canEdit = hasPermission('manage-journals') && voucher.status === 'posted';

  function handleCancel(v: Voucher) {
    if (!confirm(`Cancel ${v.number}? A reversing entry will be posted and any invoices or bills it paid will be unpaid again.`)) return;
    cancel.mutate(v.id, {
      onSuccess: () => toast.success(`${v.number} cancelled`),
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex items-center justify-between gap-2 print:hidden">
        <Link href={path} className="text-sm text-muted-foreground hover:underline">Back to {many.toLowerCase()}</Link>
        <div className="flex gap-2">
          {canEdit && (
            <Button variant="ghost" className="text-destructive hover:text-destructive" disabled={cancel.isPending} onClick={() => handleCancel(voucher)}>
              Cancel voucher
            </Button>
          )}
          <Button variant="outline" onClick={() => window.print()}>Print</Button>
        </div>
      </div>

      <VoucherPaper voucher={voucher} />

      <div className="flex gap-4 text-sm print:hidden">
        {voucher.journal_entry_id && (
          <Link className="underline underline-offset-4" href={`/accounting/journal-entries/${voucher.journal_entry_id}`}>Journal entry</Link>
        )}
        {voucher.cancel_journal_entry_id && (
          <Link className="underline underline-offset-4" href={`/accounting/journal-entries/${voucher.cancel_journal_entry_id}`}>Reversing entry</Link>
        )}
      </div>

      {canEdit && voucher.unallocated > 0 && <ApplyAdvance voucher={voucher} />}
    </div>
  );
}

/** The part that is printed. */
function VoucherPaper({ voucher }: { voucher: Voucher }) {
  const { one } = voucherLabel[voucher.type];
  const isReceipt = voucher.type === 'receipt';
  const currency = voucher.company?.currency ?? '';
  const details: [string, string | null | undefined][] = [
    [isReceipt ? 'Received from' : 'Paid to', voucher.party?.name],
    ['Account', voucher.counter_account && `${voucher.counter_account.code} · ${voucher.counter_account.name}`],
    ['Refund for return', voucher.return_note?.number],
    ['Method', methodLabel[voucher.method]],
    ['Reference', voucher.reference],
    [isReceipt ? 'Into' : 'From', voucher.cash_account?.name],
    ['Notes', voucher.notes],
  ];

  return (
    <div className="border rounded-xl p-6 space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- a data URI, nothing for next/image to optimise */}
          {voucher.company?.logo && <img src={voucher.company.logo} alt="" className="max-h-16 max-w-32 object-contain" />}
          <div>
            <p className="text-lg font-bold">{voucher.company?.name}</p>
            <p className="text-sm text-muted-foreground whitespace-pre-line">{voucher.company?.address}</p>
            {voucher.company?.tax_number && <p className="text-sm text-muted-foreground">Tax No. {voucher.company.tax_number}</p>}
          </div>
        </div>
        <div className="text-end">
          <h1 className="text-xl font-bold">{one} · {isReceipt ? 'سند قبض' : 'سند صرف'}</h1>
          <p className="font-mono">{voucher.number}</p>
          <p className="text-sm">{voucher.date}</p>
          {voucher.status === 'cancelled' && <Badge variant="destructive">Cancelled on {voucher.cancelled_on}</Badge>}
        </div>
      </div>

      <div className="border rounded-lg p-4 space-y-1">
        <p className="text-2xl font-bold">{formatCents(voucher.amount, currency)}</p>
        <p className="text-sm">{amountInEnglish(voucher.amount, currency)}</p>
        <p className="text-sm" dir="rtl">{amountInArabic(voucher.amount, currency)}</p>
      </div>

      <dl className="grid grid-cols-2 gap-4 text-sm">
        {details.filter(([, value]) => value).map(([label, value]) => (
          <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="font-medium">{value}</dd></div>
        ))}
      </dl>

      {(voucher.allocations.length > 0 || voucher.unallocated > 0) && (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-muted-foreground">
              <th className="py-1 text-start font-medium">{isReceipt ? 'Invoice' : 'Bill'}</th>
              <th className="py-1 text-end font-medium">Amount</th>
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
                <td className="py-1">Advance</td>
                <td className="py-1 text-end">{formatCents(voucher.unallocated)}</td>
              </tr>
            )}
          </tbody>
        </table>
      )}

      <div className="grid grid-cols-2 gap-12 pt-12 text-sm text-center">
        <p className="border-t pt-2">{isReceipt ? 'Received by' : 'Approved by'}</p>
        <p className="border-t pt-2">{isReceipt ? 'Paid by' : 'Received by'}</p>
      </div>
    </div>
  );
}

function ApplyAdvance({ voucher }: { voucher: Voucher }) {
  const { data: documents } = useOpenDocuments(voucher.party_type, voucher.party?.id ?? 0);
  const allocate = useAllocateVoucher();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(today());
  const [amounts, setAmounts] = useState<AmountInputs>({});

  if (!documents?.length) return null;
  const title = `Apply the ${formatCents(voucher.unallocated)} advance`;

  if (!open) return <Button className="print:hidden" onClick={() => setOpen(true)}>{title}</Button>;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const allocations = toAllocations(amounts);
    if (!allocations.length || allocatedTotal(amounts) > voucher.unallocated) {
      toast.error(allocations.length ? 'The amounts are more than the advance left' : 'Enter an amount for at least one document');
      return;
    }
    allocate.mutate({ id: voucher.id, date, allocations }, {
      onSuccess: () => { toast.success('Advance applied'); setAmounts({}); setOpen(false); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <div className="print:hidden">
      <FormPanel title={title} onSubmit={handleSubmit} onCancel={() => setOpen(false)} submitLabel="Apply" pending={allocate.isPending}>
        <Field label="Date" required>
          <Input type="date" min={voucher.date} value={date} onChange={(e) => setDate(e.target.value)} required />
        </Field>
        <div className="sm:col-span-2">
          <AllocationTable documents={documents} available={voucher.unallocated} value={amounts} onChange={setAmounts} />
        </div>
      </FormPanel>
    </div>
  );
}
