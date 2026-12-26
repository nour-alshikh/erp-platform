'use client';

import { useState } from 'react';
import { confirm } from '@/components/ui/confirm';
import { toast } from 'sonner';
import type { PosReceipt, PosReturn } from '@/lib/api/pos';
import { useCancelPosReturn, useCreatePosReturn, useFindReceipt, usePosReturns } from '@/lib/hooks/usePOS';
import { formatCents, formatNumber } from '@/lib/utils/money';
import { isolate, t, term } from '@/lib/i18n';
import { formatDateTime, formatTime } from '@/lib/utils/dates';
import { Field, SelectField, apiError } from '@/components/forms';
import { PermissionGate } from '@/components/layout/PermissionGate';
import { StatusBadge } from '@/components/ui/status-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ReturnLines, chosenLines, type QtyInputs } from './ReturnLines';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import { Card } from '@/components/ui/card';

/** Returns paid from the open session, on a receipt of any session. */
export function PosReturns({ sessionId }: { sessionId: number }) {
  const { data: returns } = usePosReturns(sessionId);
  const cancel = useCancelPosReturn();

  async function handleCancel(r: PosReturn) {
    const params = { number: r.return_number, total: formatCents(r.total) };
    if (!(await confirm({
      title: t('Cancel {number}?', params),
      text: r.method === 'cash'
        ? t('Give the goods to the customer and take {total} back into the drawer.', params)
        : t('Give the goods to the customer and charge {total} to the card again.', params),
      action: t('Cancel return'), icon: 'block', danger: true,
    }))) return;
    cancel.mutate(r.id, {
      onSuccess: () => toast.success(t('{number} cancelled', { number: r.return_number })),
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <div className="space-y-3">
      <h2 className="text-lg font-semibold">{t('Returns in this session')}</h2>
      <PermissionGate permission="manage-pos-sessions"><NewReturn /></PermissionGate>
      {!!returns?.length && (
        <div className="rounded-xl border bg-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Return #')}</TableHead>
                <TableHead>{t('Receipt #')}</TableHead>
                <TableHead>{t('Time')}</TableHead>
                <TableHead>{t('Items')}</TableHead>
                <TableHead>{t('Refunded by')}</TableHead>
                <TableHead className="text-end">{t('Total')}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {returns.map((r) => (
                <TableRow key={r.id} className={r.cancelled_on ? 'opacity-60' : ''}>
                  <TableCell className="font-mono text-xs">{r.return_number}</TableCell>
                  <TableCell className="font-mono text-xs">{r.transaction_number}</TableCell>
                  <TableCell className="text-sm">{formatTime(r.date)}</TableCell>
                  <TableCell className="text-sm">{r.lines.map((l) => `${formatNumber(l.qty)}× ${isolate(l.product?.name)}`).join(t(', '))}</TableCell>
                  <TableCell className="text-sm">{term(r.method)}</TableCell>
                  <TableCell className="text-end font-medium">{formatCents(r.total)}</TableCell>
                  <TableCell className="text-end">
                    {r.cancelled_on ? <StatusBadge status="cancelled" /> : (
                      <PermissionGate permission="manage-pos-sessions">
                        <IconButton icon="block" label={t('Cancel return')} variant="danger" pending={cancel.isPending} onClick={() => handleCancel(r)} />
                      </PermissionGate>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

function NewReturn() {
  const find = useFindReceipt();
  const [number, setNumber] = useState('');
  const receipt = find.data;

  function handleFind(e: React.FormEvent) {
    e.preventDefault();
    find.mutate(number.trim(), {
      onError: (err: any) => toast.error(err?.response?.status === 404 ? t('No receipt has this number') : apiError(err)),
    });
  }

  function handleDone() {
    find.reset();
    setNumber('');
  }

  return (
    <Card className="space-y-4">
      <form onSubmit={handleFind} className="flex items-end gap-3">
        <Field label={t('Receipt number')} className="w-64">
          <Input value={number} onChange={(e) => setNumber(e.target.value)} placeholder="TXN-20261224-0001" required />
        </Field>
        <Button type="submit" variant="outline" loading={find.isPending}><Icon name="search" />{find.isPending ? t('Searching…') : t('Find receipt')}</Button>
      </form>
      {receipt?.status === 'voided' && <p className="text-sm text-destructive">{t('This sale was voided, so there is nothing to return.')}</p>}
      {receipt?.status === 'completed' && <ReturnReceipt key={receipt.id} receipt={receipt} onDone={handleDone} />}
    </Card>
  );
}

function ReturnReceipt({ receipt, onDone }: { receipt: PosReceipt; onDone: () => void }) {
  const create = useCreatePosReturn();
  const [qty, setQty] = useState<QtyInputs>({});
  const [method, setMethod] = useState<'cash' | 'card'>('cash');
  const paidByCard = receipt.payments.some((p) => p.method === 'card');

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const lines = chosenLines(qty);
    if (!lines.length) {
      toast.error(t('Enter a quantity for at least one product'));
      return;
    }
    create.mutate({
      pos_transaction_id: receipt.id, method,
      lines: lines.map((l) => ({ pos_transaction_line_id: l.id, qty: l.qty })),
    }, {
      onSuccess: (saved) => { toast.success(t('{returnNumber}: give back {total}', { returnNumber: saved.return_number, total: formatCents(saved.total) })); onDone(); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <p className="text-sm">
        <span className="font-mono">{receipt.transaction_number}</span> · {formatDateTime(receipt.date)} {t('· Total')} {formatCents(receipt.total)}
      </p>
      <ReturnLines
        lines={receipt.lines.map((l) => ({ id: l.id, name: l.product?.name ?? '—', qty: l.qty, returned: l.returned_qty, total: l.total, tax: l.tax }))}
        value={qty}
        onChange={setQty}
      />
      <div className="flex items-end gap-3">
        <Field name="method" label={t('Refund by')} className="w-40">
          <SelectField value={method} onChange={(e) => setMethod(e.target.value as 'cash' | 'card')}>
            <option value="cash">{t('Cash')}</option>
            {paidByCard && <option value="card">{t('Card')}</option>}
          </SelectField>
        </Field>
        <Button type="submit" loading={create.isPending}><Icon name="save" />{create.isPending ? t('Saving…') : t('Save return')}</Button>
        <Button type="button" variant="ghost" onClick={onDone}><Icon name="close" />{t('Cancel')}</Button>
      </div>
      <p className="text-xs text-muted-foreground">{t('The goods go back to this session’s warehouse. A cash refund comes out of this session’s drawer.')}</p>
    </form>
  );
}
