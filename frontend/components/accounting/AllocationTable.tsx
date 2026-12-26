'use client';

import type { AllocationInput, OpenDocument } from '@/lib/api/vouchers';
import { formatCents, toCents } from '@/lib/utils/money';
import { t } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Icon } from '@/components/ui/icon';

/** Amounts typed per document id. */
export type AmountInputs = Record<number, string>;

export function toAllocations(inputs: AmountInputs): AllocationInput[] {
  return Object.entries(inputs)
    .map(([id, value]) => ({ document_id: Number(id), amount: toCents(value || '0') }))
    .filter((a) => a.amount > 0);
}

export const allocatedTotal = (inputs: AmountInputs) => toAllocations(inputs).reduce((sum, a) => sum + a.amount, 0);

/** Choose how much of `available` (cents) goes to each open invoice or bill. */
export function AllocationTable({
  documents,
  available,
  value,
  onChange,
}: {
  documents: OpenDocument[];
  available: number;
  value: AmountInputs;
  onChange: (value: AmountInputs) => void;
}) {
  function applyOldestFirst() {
    let left = available;
    const next: AmountInputs = {};
    for (const doc of documents) {
      const amount = Math.min(left, doc.balance_due);
      if (amount <= 0) break;
      next[doc.id] = String(amount / 100);
      left -= amount;
    }
    onChange(next);
  }

  return (
    <div className="space-y-2">
      <div className="flex justify-end">
        <Button type="button" size="sm" variant="outline" onClick={applyOldestFirst} disabled={!(available > 0)}>
          <Icon name="sort" />{t('Apply to oldest first')}
        </Button>
      </div>
      <div className="rounded-xl border bg-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('Number')}</TableHead>
              <TableHead>{t('Due date')}</TableHead>
              <TableHead className="text-end">{t('Balance due')}</TableHead>
              <TableHead className="w-40">{t('Amount to apply')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {documents.map((doc) => (
              <TableRow key={doc.id}>
                <TableCell className="font-mono text-sm">{doc.number}</TableCell>
                <TableCell>{formatDate(doc.due_date)}</TableCell>
                <TableCell className="text-end">{formatCents(doc.balance_due, doc.currency)}</TableCell>
                <TableCell>
                  <Input
                    type="number" money
                    min="0"
                    step="0.01"
                    max={doc.balance_due / 100}
                    aria-label={t('Amount to apply to {number}', { number: doc.number })}
                    value={value[doc.id] ?? ''}
                    onChange={(e) => onChange({ ...value, [doc.id]: e.target.value })}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
