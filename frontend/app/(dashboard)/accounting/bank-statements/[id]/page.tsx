'use client';

import { Presence } from '@/components/ui/presence';
import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { confirm } from '@/components/ui/confirm';
import { toast } from 'sonner';
import type { BankLine, BookLine, Reconciliation } from '@/lib/api/bank';
import { useAutoMatch, useDeleteStatement, useMatchLines, useReconciliation, useSetStatementStatus, useUnmatch } from '@/lib/hooks/useBank';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { formatCents, formatNumber } from '@/lib/utils/money';
import { formatDate } from '@/lib/utils/dates';
import { t } from '@/lib/i18n';
import { apiError } from '@/components/forms';
import { BankVoucherForm } from '@/components/accounting/BankVoucherForm';
import { StatusBadge } from '@/components/ui/status-badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Choice } from '@/components/ui/choice';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import { Checkbox } from '@/components/ui/checkbox';
import { cardStyles } from '@/components/ui/card';
import { Card } from '@/components/ui/card';
import { AmountsSkeleton, PageSkeleton, RowsSkeleton, TextSkeleton } from '@/components/ui/skeletons';

const total = (lines: { amount: number }[]) => lines.reduce((sum, line) => sum + line.amount, 0);
const onError = (err: unknown) => { toast.error(apiError(err)); };

export default function BankStatementPage() {
  const { id } = useParams<{ id: string }>();
  const { data, isLoading } = useReconciliation(Number(id));

  if (isLoading) return (
    <PageSkeleton back actions={['w-24', 'w-44', 'w-36']} note={<TextSkeleton line="h-6" className="w-72" />}>
      <Card className="max-w-xl"><AmountsSkeleton rows={5} /></Card>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {['bank', 'books'].map((side) => (
          <div key={side} className={cn('space-y-2', side === 'books' && 'max-lg:hidden')}>
            <TextSkeleton line="h-6" className="w-40" />
            <div className={cn(cardStyles, 'px-3')}><RowsSkeleton className="py-2" /></div>
          </div>
        ))}
      </div>
    </PageSkeleton>
  );
  if (!data) return <p className="text-destructive">{t('Statement not found.')}</p>;

  return <Reconcile data={data} />;
}

function Reconcile({ data }: { data: Reconciliation }) {
  const router = useRouter();
  const { hasPermission } = usePermissions();
  const autoMatch = useAutoMatch();
  const match = useMatchLines();
  const setStatus = useSetStatementStatus();
  const remove = useDeleteStatement();
  const [bankIds, setBankIds] = useState<number[]>([]);
  const [bookIds, setBookIds] = useState<number[]>([]);
  const [recording, setRecording] = useState(false);

  const canManage = hasPermission('manage-journals');
  const canEdit = canManage && data.status === 'open';
  const openBank = data.bank_lines.filter((l) => !l.match_id);
  const openBooks = data.book_lines.filter((l) => !l.match_id);
  // Lines that were matched meanwhile are no longer chosen.
  const chosenBank = openBank.filter((l) => bankIds.includes(l.id));
  const chosenBooks = openBooks.filter((l) => bookIds.includes(l.id));
  const difference = total(chosenBank) - total(chosenBooks);
  const single = chosenBank.length === 1 && !chosenBooks.length && !chosenBank[0].is_opening ? chosenBank[0] : null;

  const [side, setSide] = useState<'bank' | 'books'>('bank');
  const clear = () => { setBankIds([]); setBookIds([]); setRecording(false); };

  function handleMatch() {
    match.mutate({ id: data.id, bank_line_ids: chosenBank.map((l) => l.id), book_line_ids: chosenBooks.map((l) => l.id) }, { onSuccess: clear, onError });
  }
  function handleAuto() {
    autoMatch.mutate(data.id, {
      onSuccess: (count) => { toast.success(count ? t('Matches made: {count}', { count: formatNumber(count) }) : t('Nothing more can be matched with certainty.')); },
      onError,
    });
  }
  async function handleDelete() {
    if (!(await confirm({ title: t('Delete this statement and its matches?'), text: t('Your vouchers and entries stay as they are.'), action: t('Delete'), icon: 'delete', danger: true }))) return;
    remove.mutate(data.id, { onSuccess: () => router.push(`/accounting/bank-accounts/${data.bank_account_id}`), onError });
  }

  return (
    <div className="space-y-6">
      <Link href={`/accounting/bank-accounts/${data.bank_account_id}`} className="text-sm text-muted-foreground hover:underline print:hidden">
        {t('Back to {name}', { name: data.account.name })}
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">{t('Bank reconciliation')}</h1>
          <p className="text-muted-foreground">
            {data.account.code} · {data.account.name} · {formatDate(data.from_date)} – {formatDate(data.to_date)}{' '}
            <StatusBadge status={data.status} />
          </p>
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2 print:hidden">
            {canEdit && data.is_last && (
              <Button variant="danger" pending={remove.isPending} onClick={handleDelete}><Icon name="delete" />{t('Delete')}</Button>
            )}
            <Button variant="outline" onClick={() => window.print()}><Icon name="print" />{t('Print')}</Button>
            {canEdit ? (
              <>
                <Button variant="outline" pending={autoMatch.isPending} onClick={handleAuto}><Icon name="auto_fix_high" />{t('Match automatically')}</Button>
                <Button disabled={openBank.length > 0} pending={setStatus.isPending} title={openBank.length ? t('Every line of the bank needs a match first') : undefined} onClick={() => setStatus.mutate({ id: data.id, action: 'close' }, { onSuccess: () => { toast.success(t('Statement closed')); }, onError })}>
                  <Icon name="lock" />{t('Close statement')}
                </Button>
              </>
            ) : (
              <Button variant="outline" pending={setStatus.isPending} onClick={() => setStatus.mutate({ id: data.id, action: 'reopen' }, { onError })}><Icon name="lock_open" />{t('Open again')}</Button>
            )}
          </div>
        )}
      </div>

      <Summary data={data} />

      {/* Side by side where there is room, or else one at a time. */}
      <Choice className="lg:hidden print:hidden" label={t('Bank reconciliation')} value={side} onChange={setSide} options={[
        { value: 'bank', label: `${t('Bank')} (${formatNumber(openBank.length)})`, icon: 'account_balance' },
        { value: 'books', label: `${t('Books')} (${formatNumber(openBooks.length)})`, icon: 'menu_book' },
      ]} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <LineList className={cn(side === 'books' && 'max-lg:hidden print:block')} title={t('On the bank statement')} empty={t('Every line of the bank has a match.')} lines={openBank} chosen={bankIds} onChange={canEdit ? setBankIds : undefined} />
        <LineList className={cn(side === 'bank' && 'max-lg:hidden print:block')} title={t('In your books only')} empty={t('Nothing in your books is waiting for the bank.')} lines={openBooks} chosen={bookIds}
          onChange={canEdit ? setBookIds : undefined} wanted={chosenBank.length ? total(chosenBank) : undefined} />
      </div>

      {canEdit && (chosenBank.length > 0 || chosenBooks.length > 0) && (
        <div className="sticky bottom-4 z-10 space-y-4 rounded-xl border bg-card p-4 shadow-lg print:hidden">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
            <span>{t('Bank')}: <b>{formatCents(total(chosenBank))}</b></span>
            <span>{t('Books')}: <b>{formatCents(total(chosenBooks))}</b></span>
            <span className={cn(difference !== 0 && 'text-destructive')}>{t('Difference')}: <b>{formatCents(difference)}</b></span>
            <div className="ms-auto flex flex-wrap justify-end gap-2">
              <Button variant="ghost" onClick={clear}><Icon name="backspace" />{t('Clear')}</Button>
              {single && !recording && <Button variant="outline" onClick={() => setRecording(true)}><Icon name="edit_note" />{t('Not in the books? Record it')}</Button>}
              <Button disabled={difference !== 0} pending={match.isPending} onClick={handleMatch}><Icon name="link" />{t('Match')}</Button>
            </div>
          </div>
          <Presence>{single && recording && <BankVoucherForm key={single.id} statementId={data.id} line={single} onDone={clear} onCancel={() => setRecording(false)} />}</Presence>
        </div>
      )}

      <MatchedList data={data} canEdit={canEdit} />
    </div>
  );
}

/** From the balance of the bank to the balance of the books. */
function Summary({ data }: { data: Reconciliation }) {
  const rows: [string, number][] = [
    [t('Closing balance of the bank'), data.closing_balance],
    [t('On the bank statement, not in your books'), 0 - data.unmatched_bank],
    [t('Money in the bank has not recorded yet'), data.outstanding_in],
    [t('Money out the bank has not recorded yet'), data.outstanding_out],
  ];

  return (
    <dl className={cn(cardStyles, 'max-w-xl p-5 text-sm')}>
      {rows.map(([label, amount]) => (
        <div key={label} className="flex justify-between gap-4 py-1"><dt className="text-muted-foreground">{label}</dt><dd>{formatCents(amount)}</dd></div>
      ))}
      <div className="mt-1 flex justify-between gap-4 border-t pt-2 font-semibold">
        <dt>{t('Balance in your books on {date}', { date: formatDate(data.to_date) })}</dt><dd>{formatCents(data.book_balance)}</dd>
      </div>
    </dl>
  );
}

function LineList({ className, title, empty, lines, chosen, onChange, wanted }: {
  className?: string;
  title: string;
  empty: string;
  lines: (BankLine | BookLine)[];
  chosen: number[];
  /** Without it the lines cannot be chosen. */
  onChange?: (ids: number[]) => void;
  /** Lines with this amount are likely the ones to choose. */
  wanted?: number;
}) {
  return (
    <section className={cn('space-y-2', className)}>
      <h2 className="font-semibold">{title} <span className="text-sm font-normal text-muted-foreground">({formatNumber(lines.length)})</span></h2>
      <div className={cn(cardStyles, 'divide-y overflow-hidden')}>
        {lines.length ? lines.map((line) => (
          <label key={line.id} className={cn('flex items-start gap-3 px-3 py-2 text-sm', onChange && 'cursor-pointer hover:bg-muted/50', line.amount === wanted && 'bg-primary/10')}>
            {onChange && (
              <Checkbox className="mt-0.5" checked={chosen.includes(line.id)}
                onChange={(e) => onChange(e.target.checked ? [...chosen, line.id] : chosen.filter((id) => id !== line.id))} />
            )}
            <LineText line={line} />
          </label>
        )) : <p className="px-3 py-6 text-center text-sm text-muted-foreground">{empty}</p>}
      </div>
    </section>
  );
}

function LineText({ line }: { line: BankLine | BookLine }) {
  return (
    <>
      <span className="min-w-0 flex-1">
        <span className="block break-words"><bdi>{line.description ?? '—'}</bdi></span>
        <span className="text-xs text-muted-foreground">
          {formatDate(line.date)}
          {line.reference && <> · {'entry_id' in line
            ? <Link className="font-medium text-brand underline-offset-4 hover:underline" href={`/accounting/journal-entries/${line.entry_id}`}><bdi>{line.reference}</bdi></Link>
            : <bdi>{line.reference}</bdi>}</>}
        </span>
      </span>
      <span className={cn('whitespace-nowrap font-medium', line.amount < 0 && 'text-destructive')}>{formatCents(line.amount)}</span>
    </>
  );
}

function MatchedList({ data, canEdit }: { data: Reconciliation; canEdit: boolean }) {
  const unmatch = useUnmatch();
  const books = data.book_lines.filter((l) => l.match_id && !l.on_later);
  const later = data.book_lines.filter((l) => l.on_later);
  const ids = Array.from(new Set([...data.bank_lines, ...books].map((l) => l.match_id).filter((id): id is number => id !== null)));

  return (
    <>
      {later.length > 0 && <LineList title={t('Recorded by the bank on a later statement')} empty="" lines={later} chosen={[]} />}
      {ids.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-semibold">{t('Matched')} <span className="text-sm font-normal text-muted-foreground">({formatNumber(ids.length)})</span></h2>
          <div className={cn(cardStyles, 'divide-y overflow-hidden')}>
            {ids.map((id) => (
              <div key={id} className="flex items-start gap-3 px-3 py-2 text-sm">
                <div className="grid flex-1 gap-x-6 gap-y-1 lg:grid-cols-2">
                  {[data.bank_lines, books].map((side, i) => (
                    <div key={i} className="space-y-1">
                      {side.filter((l) => l.match_id === id).map((l) => <div key={l.id} className="flex gap-3"><LineText line={l} /></div>)}
                    </div>
                  ))}
                </div>
                {canEdit && (
                  <IconButton icon="undo" label={t('Undo')} className="print:hidden" pending={unmatch.isPending} onClick={() => unmatch.mutate(id, { onError })} />
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
