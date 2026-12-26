'use client';

import { Fragment, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import type { DepreciationRun } from '@/lib/api/assets';
import { useAssetSummary, useDepreciationRuns, useUndoRun } from '@/lib/hooks/useAssets';
import { useListState } from '@/lib/hooks/useList';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { t, term } from '@/lib/i18n';
import { formatCents, formatNumber } from '@/lib/utils/money';
import { DepreciationDue, monthOf } from '@/components/assets/DepreciationDue';
import { apiError } from '@/components/forms';
import { ListPager } from '@/components/lists';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableEmpty } from '@/components/ui/table';

export default function DepreciationPage() {
  const list = useListState();
  const runs = useDepreciationRuns(list.filters);
  const { data: summary } = useAssetSummary();
  const { hasPermission } = usePermissions();
  const undo = useUndoRun();
  const [open, setOpen] = useState<number | null>(null);
  const rows = runs.data?.data;

  function handleUndo(run: DepreciationRun) {
    if (!confirm(t('Undo the depreciation of {month}? A reversing entry will be posted.', { month: monthOf(run.month) }))) return;
    undo.mutate(run.id, {
      onSuccess: () => toast.success(t('Depreciation of {month} undone', { month: monthOf(run.month) })),
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <div className="space-y-6">
      <Link href="/assets/fixed-assets" className="text-sm text-muted-foreground hover:underline">{t('Back to fixed assets')}</Link>
      <h1 className="text-2xl font-bold">{t('Depreciation')}</h1>
      <p className="text-sm text-muted-foreground max-w-3xl">
        {t('Each month a part of the cost of every asset becomes an expense. Record a month after it ends. An asset you add late catches up by itself.')}
      </p>
      <DepreciationDue />

      {runs.isLoading ? (
        <TableSkeleton />
      ) : (
        <div className="rounded-xl border bg-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Month')}</TableHead>
                <TableHead>{t('Assets')}</TableHead>
                <TableHead>{t('Status')}</TableHead>
                <TableHead className="text-end">{t('Amount')}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows?.length ? rows.map((run) => (
                <Fragment key={run.id}>
                  <TableRow>
                    <TableCell className="font-medium">{monthOf(run.month)}</TableCell>
                    <TableCell>
                      <button className="font-medium text-brand underline-offset-4 hover:underline" aria-expanded={open === run.id} onClick={() => setOpen(open === run.id ? null : run.id)}>
                        {t('Assets: {count}', { count: formatNumber(run.lines.length) })}
                      </button>
                    </TableCell>
                    <TableCell><Badge variant={run.status === 'posted' ? 'default' : 'destructive'}>{term(run.status)}</Badge></TableCell>
                    <TableCell className={`text-end font-medium ${run.status === 'cancelled' ? 'line-through text-muted-foreground' : ''}`}>{formatCents(run.amount)}</TableCell>
                    <TableCell className="text-end whitespace-nowrap">
                      {run.journal_entry_id && <Link className="font-medium text-brand underline-offset-4 hover:underline text-sm" href={`/accounting/journal-entries/${run.journal_entry_id}`}>{t('Journal entry')}</Link>}
                      {run.id === summary?.last_run_id && hasPermission('manage-journals') && (
                        <Button variant="ghost" size="sm" className="ms-2 text-destructive hover:text-destructive" disabled={undo.isPending} onClick={() => handleUndo(run)}>{t('Undo')}</Button>
                      )}
                    </TableCell>
                  </TableRow>
                  {open === run.id && run.lines.map((line) => (
                    <TableRow key={line.id} className="bg-muted/30">
                      <TableCell />
                      <TableCell colSpan={2}>
                        <Link className="hover:underline" href={`/assets/fixed-assets/${line.asset_id}`}>{line.number} · <bdi>{line.name}</bdi></Link>
                      </TableCell>
                      <TableCell className="text-end">{formatCents(line.amount)}</TableCell>
                      <TableCell />
                    </TableRow>
                  ))}
                </Fragment>
              )) : (
                <TableEmpty colSpan={5}>{t('No depreciation recorded yet.')}</TableEmpty>
              )}
            </TableBody>
          </Table>
        </div>
      )}
      <ListPager list={list} query={runs} />
    </div>
  );
}
