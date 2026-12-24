'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { toast } from 'sonner';
import type { ReturnModule, ReturnNote } from '@/lib/api/returns';
import type { VoucherMethod } from '@/lib/api/vouchers';
import { useAllocateReturn, useRefundReturn, useReturn, useReturnOpenDocuments } from '@/lib/hooks/useReturns';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { formatCents, toCents } from '@/lib/utils/money';
import { AllocationTable, allocatedTotal, toAllocations, type AmountInputs } from '@/components/accounting/AllocationTable';
import { methodLabel } from '@/components/accounting/labels';
import { Field, FormPanel, NativeSelect, apiError, today } from '@/components/forms';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { returnLabel } from './labels';

export function ReturnDetails({ module }: { module: ReturnModule }) {
  const { id } = useParams<{ id: string }>();
  const label = returnLabel[module];
  const { data: note, isLoading } = useReturn(module, Number(id));
  const { hasPermission } = usePermissions();

  if (isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (!note) return <p className="text-destructive">Return not found.</p>;

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex items-center justify-between gap-2 print:hidden">
        <Link href={label.path} className="text-sm text-muted-foreground hover:underline">Back to {label.title.toLowerCase()}</Link>
        <Button variant="outline" onClick={() => window.print()}>Print</Button>
      </div>

      <ReturnPaper module={module} note={note} />

      {note.journal_entry_id && hasPermission('view-accounting') && (
        <p className="text-sm print:hidden">
          <Link className="underline underline-offset-4" href={`/accounting/journal-entries/${note.journal_entry_id}`}>Journal entry</Link>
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
    <div className="border rounded-xl p-6 space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- a data URI, nothing for next/image to optimise */}
          {note.company?.logo && <img src={note.company.logo} alt="" className="max-h-16 max-w-32 object-contain" />}
          <div>
            <p className="text-lg font-bold">{note.company?.name}</p>
            <p className="text-sm text-muted-foreground whitespace-pre-line">{note.company?.address}</p>
            {note.company?.tax_number && <p className="text-sm text-muted-foreground">Tax No. {note.company.tax_number}</p>}
          </div>
        </div>
        <div className="text-end">
          <h1 className="text-xl font-bold">{label.one} · {label.arabic}</h1>
          <p className="font-mono">{note.number}</p>
          <p className="text-sm">{note.date}</p>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-4 text-sm">
        <div><dt className="text-muted-foreground">{label.party}</dt><dd className="font-medium">{note.party?.name}</dd></div>
        <div><dt className="text-muted-foreground">{label.document}</dt><dd className="font-medium font-mono">{note.document_number}</dd></div>
        <div><dt className="text-muted-foreground">Warehouse</dt><dd className="font-medium">{note.warehouse?.name}</dd></div>
        {note.notes && <div><dt className="text-muted-foreground">Notes</dt><dd className="font-medium">{note.notes}</dd></div>}
      </dl>

      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-muted-foreground">
            <th className="py-1 text-start font-medium">Product</th>
            <th className="py-1 text-end font-medium">Quantity</th>
            <th className="py-1 text-end font-medium">Amount</th>
          </tr>
        </thead>
        <tbody>
          {note.lines?.map((l) => (
            <tr key={l.id} className="border-b">
              <td className="py-1">{l.product?.name ?? '—'}</td>
              <td className="py-1 text-end">{l.qty}</td>
              <td className="py-1 text-end">{formatCents(l.total)}</td>
            </tr>
          ))}
          {note.tax > 0 && (
            <tr>
              <td className="py-1" colSpan={2}>VAT</td>
              <td className="py-1 text-end">{formatCents(note.tax)}</td>
            </tr>
          )}
          <tr className="font-bold">
            <td className="py-2" colSpan={2}>Total</td>
            <td className="py-2 text-end">{formatCents(note.total, note.company?.currency)}</td>
          </tr>
        </tbody>
      </table>

      <div className="text-sm space-y-1">
        {note.applied_amount > 0 && <Row label={`Taken off ${note.document_number}`} amount={note.applied_amount} />}
        {note.allocations?.map((a) => <Row key={a.id} label={`Used on ${a.number ?? '—'}`} amount={a.amount} />)}
        {note.refunds?.map((r) => (
          <Row key={r.voucher_id} amount={r.amount} label={(
            <>Paid back on {r.date} — {canOpenVouchers
              ? <Link href={`/accounting/vouchers/${r.voucher_id}`} className="underline underline-offset-4">{r.number}</Link>
              : r.number}</>
          )} />
        ))}
        {note.remaining > 0 && <div className="font-semibold"><Row label="Credit left" amount={note.remaining} /></div>}
      </div>
    </div>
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
      {!action && (
        <div className="flex flex-wrap gap-2">
          {!!documents?.length && <Button onClick={() => setAction('apply')}>Use {formatCents(note.remaining)} on another {label.document.toLowerCase()}</Button>}
          <Button variant="outline" onClick={() => setAction('refund')}>{label.refund}</Button>
        </div>
      )}
      {action === 'apply' && documents && <ApplyForm module={module} note={note} documents={documents} onClose={close} />}
      {action === 'refund' && <RefundForm module={module} note={note} onClose={close} />}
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
      toast.error(allocations.length ? 'The amounts are more than the credit left' : 'Enter an amount for at least one document');
      return;
    }
    allocate.mutate({ date, allocations }, {
      onSuccess: () => { toast.success('Credit used'); onClose(); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <FormPanel title={`Use the ${formatCents(note.remaining)} credit`} onSubmit={handleSubmit} onCancel={onClose} submitLabel="Apply" pending={allocate.isPending}>
      <Field label="Date" required>
        <Input type="date" min={note.date} value={date} onChange={(e) => setDate(e.target.value)} required />
      </Field>
      <div className="sm:col-span-2">
        <AllocationTable documents={documents} available={note.remaining} value={amounts} onChange={setAmounts} />
      </div>
    </FormPanel>
  );
}

function RefundForm({ module, note, onClose }: { module: ReturnModule; note: ReturnNote; onClose: () => void }) {
  const label = returnLabel[module];
  const refund = useRefundReturn(module, note.id);
  const [date, setDate] = useState(today());
  const [amount, setAmount] = useState(String(note.remaining / 100));
  const [method, setMethod] = useState<VoucherMethod>('cash');
  const [reference, setReference] = useState('');

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    refund.mutate({ date, amount: toCents(amount), method, reference: reference || undefined }, {
      onSuccess: (voucher) => { toast.success(`${voucher.number} saved`); onClose(); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <FormPanel title={label.refund} onSubmit={handleSubmit} onCancel={onClose} submitLabel="Save voucher" pending={refund.isPending}>
      <Field label="Amount" required hint={label.refundHint}>
        <Input type="number" min="0.01" step="0.01" max={note.remaining / 100} value={amount} onChange={(e) => setAmount(e.target.value)} required />
      </Field>
      <Field label="Date" required>
        <Input type="date" min={note.date} value={date} onChange={(e) => setDate(e.target.value)} required />
      </Field>
      <Field label="Method" required hint="Cash uses 1010 Cash; anything else uses 1015 Bank">
        <NativeSelect value={method} onChange={(e) => setMethod(e.target.value as VoucherMethod)}>
          {(Object.keys(methodLabel) as VoucherMethod[]).map((m) => <option key={m} value={m}>{methodLabel[m]}</option>)}
        </NativeSelect>
      </Field>
      {method !== 'cash' && (
        <Field label="Reference" hint="Cheque or transfer number">
          <Input value={reference} maxLength={100} onChange={(e) => setReference(e.target.value)} />
        </Field>
      )}
    </FormPanel>
  );
}
