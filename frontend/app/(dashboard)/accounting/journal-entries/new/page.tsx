'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useAccounts } from '@/lib/hooks/useAccounting';
import { useCreateJournalEntry } from '@/lib/hooks/useAccounting';
import { formatCents, toCents } from '@/lib/utils/money';
import { t } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { SelectField, apiError, today, RemoveButton } from '@/components/forms';
import { BranchField } from '@/components/BranchField';
import { Icon } from '@/components/ui/icon';

interface LineItem {
  account_id: number | null;
  description: string;
  debit: string;
  credit: string;
}

const emptyLine = (): LineItem => ({ account_id: null, description: '', debit: '', credit: '' });

export default function NewJournalEntryPage() {
  const router = useRouter();
  const { data: accounts } = useAccounts();
  const createMutation = useCreateJournalEntry();

  const [date, setDate]              = useState(today());
  const [reference, setReference]    = useState('');
  const [description, setDescription] = useState('');
  const [branchId, setBranchId]      = useState('');
  const [lines, setLines]            = useState<LineItem[]>([emptyLine(), emptyLine()]);

  const totalDebit  = useMemo(() => lines.reduce((s, l) => s + toCents(l.debit  || '0'), 0), [lines]);
  const totalCredit = useMemo(() => lines.reduce((s, l) => s + toCents(l.credit || '0'), 0), [lines]);
  const balanced    = totalDebit > 0 && totalDebit === totalCredit;

  function updateLine(index: number, field: keyof LineItem, value: string | number | null) {
    setLines((prev) =>
      prev.map((l, i) => (i === index ? { ...l, [field]: value } : l))
    );
  }

  function addLine() {
    setLines((prev) => [...prev, emptyLine()]);
  }

  function removeLine(index: number) {
    if (lines.length <= 2) return;
    setLines((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!balanced) {
      toast.error(t('Entry is unbalanced — debits must equal credits.'));
      return;
    }

    const payload = {
      date,
      reference:   reference || undefined,
      description: description || undefined,
      branch_id:   branchId ? Number(branchId) : undefined,
      lines: lines
        .filter((l) => l.account_id)
        .map((l) => ({
          account_id:  l.account_id as number,
          debit:       toCents(l.debit  || '0'),
          credit:      toCents(l.credit || '0'),
          description: l.description || undefined,
        })),
    };

    createMutation.mutate(payload, {
      onSuccess: () => {
        toast.success(t('Journal entry created'));
        router.push('/accounting/journal-entries');
      },
      onError: (e: any) =>
        toast.error(apiError(e, t('Failed to create entry'))),
    });
  }

  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="text-2xl font-bold">{t('New Journal Entry')}</h1>

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card>
          <CardHeader><CardTitle>{t('Header')}</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-3 gap-4">
            <div className="space-y-1">
              <label className="text-sm font-medium">{t('Date *')}</label>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium">{t('Reference')}</label>
              <Input
                placeholder={t('e.g. INV-001')}
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
            </div>
            <div className="space-y-1 col-span-1">
              <label className="text-sm font-medium">{t('Description')}</label>
              <Input
                placeholder={t('Optional note')}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <BranchField value={branchId} onChange={setBranchId} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>{t('Lines')}</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {/* On a phone the lines scroll sideways instead of shrinking. The padding leaves room for the focus ring. */}
            <div className="-m-1 overflow-x-auto p-1">
              <div className="min-w-160 space-y-2">
                {/* Header row */}
                <div className="grid grid-cols-[1fr_1fr_100px_100px_32px] gap-2 text-xs font-medium text-muted-foreground px-1">
                  <span>{t('Account')}</span>
                  <span>{t('Description')}</span>
                  <span className="text-end">{t('Debit')}</span>
                  <span className="text-end">{t('Credit')}</span>
                  <span />
                </div>

                {lines.map((line, idx) => (
                  <div key={idx} className="grid grid-cols-[1fr_1fr_100px_100px_32px] gap-2 items-center">
                    <SelectField
                      value={line.account_id ? String(line.account_id) : ''}
                      onChange={(e) => updateLine(idx, 'account_id', e.target.value ? Number(e.target.value) : null)}
                    >
                      <option value="">{t('Select account')}</option>
                      {accounts?.map((a: any) => (
                        <option key={a.id} value={a.id}>{a.code} — {a.name}</option>
                      ))}
                    </SelectField>

                    <Input
                      placeholder={t('Description')}
                      value={line.description}
                      onChange={(e) => updateLine(idx, 'description', e.target.value)}
                    />

                    <Input
                      className="text-end"
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="0.00"
                      value={line.debit}
                      onChange={(e) => {
                        updateLine(idx, 'debit', e.target.value);
                        if (e.target.value) updateLine(idx, 'credit', '');
                      }}
                    />

                    <Input
                      className="text-end"
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="0.00"
                      value={line.credit}
                      onChange={(e) => {
                        updateLine(idx, 'credit', e.target.value);
                        if (e.target.value) updateLine(idx, 'debit', '');
                      }}
                    />

                    <RemoveButton label={t('Remove line {number}', { number: idx + 1 })} onClick={() => removeLine(idx)} disabled={lines.length <= 2} />
                  </div>
                ))}

                <Button type="button" variant="ghost" size="sm" onClick={addLine}>
                  <Icon name="playlist_add" />{t('Add Line')}
                </Button>

                {/* Totals */}
                <div className="grid grid-cols-[1fr_1fr_100px_100px_32px] gap-2 border-t pt-2 mt-2">
                  <span className="col-span-2 text-sm font-medium text-end pe-2">{t('Totals')}</span>
                  <span
                    className={cn(
                      'text-end font-mono text-sm font-semibold',
                      balanced ? 'text-success' : 'text-destructive'
                    )}
                  >
                    {formatCents(totalDebit)}
                  </span>
                  <span
                    className={cn(
                      'text-end font-mono text-sm font-semibold',
                      balanced ? 'text-success' : 'text-destructive'
                    )}
                  >
                    {formatCents(totalCredit)}
                  </span>
                  <span />
                </div>
              </div>
            </div>

            {!balanced && totalDebit + totalCredit > 0 && (
              <p className="text-sm text-destructive">
                {t('Difference: {amount} — entry must balance.', { amount: formatCents(Math.abs(totalDebit - totalCredit)) })}
              </p>
            )}
          </CardContent>
        </Card>

        <div className="flex gap-3">
          <Button type="submit" disabled={!balanced} loading={createMutation.isPending}>
            <Icon name="save" />{createMutation.isPending ? t('Saving…') : t('Save Draft')}
          </Button>
          <Button type="button" variant="outline" onClick={() => router.push('/accounting/journal-entries')}>
            <Icon name="close" />{t('Cancel')}
          </Button>
        </div>
      </form>
    </div>
  );
}
