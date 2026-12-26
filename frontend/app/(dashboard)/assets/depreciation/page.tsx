'use client';

import Link from 'next/link';
import { confirm } from '@/components/ui/confirm';
import { toast } from 'sonner';
import type { DepreciationRun } from '@/lib/api/assets';
import { useAssetSummary, useDepreciationRuns, useUndoRun } from '@/lib/hooks/useAssets';
import { useListState } from '@/lib/hooks/useList';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { t } from '@/lib/i18n';
import { formatCents, formatNumber } from '@/lib/utils/money';
import { DepreciationDue, monthOf } from '@/components/assets/DepreciationDue';
import { apiError } from '@/components/forms';
import { StatusBadge } from '@/components/ui/status-badge';
import { DataTable } from '@/components/DataTable';
import { FilterSelect } from '@/components/lists';

export default function DepreciationPage() {
  const list = useListState('status');
  const runs = useDepreciationRuns(list.filters);
  const { data: summary } = useAssetSummary();
  const { hasPermission } = usePermissions();
  const undo = useUndoRun();

  async function handleUndo(run: DepreciationRun) {
    if (!(await confirm({ title: t('Undo the depreciation of {month}?', { month: monthOf(run.month) }), text: t('A reversing entry will be posted.'), action: t('Undo'), icon: 'undo', danger: true }))) return;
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

      <DataTable
        list={list} query={runs} search={false}
        empty={t('No depreciation recorded yet.')}
        filters={<FilterSelect list={list} name="status" all={t('All statuses')} values={['posted', 'cancelled']} />}
        columns={[
          { label: t('Month'), sort: 'month', cell: (run) => <span className="font-medium">{monthOf(run.month)}</span> },
          { label: t('Assets'), end: true, cell: (run) => formatNumber(run.lines.length) },
          { label: t('Status'), sort: 'status', card: 'badge', cell: (run) => <StatusBadge status={run.status} /> },
          { label: t('Amount'), sort: 'amount', end: true, cell: (run) => <span className={run.status === 'cancelled' ? 'text-muted-foreground line-through' : 'font-medium'}>{formatCents(run.amount)}</span> },
        ]}
        details={(run) => (
          <ul className="divide-y">
            {run.lines.map((line) => (
              <li key={line.id} className="flex flex-wrap justify-between gap-x-4 py-1.5">
                <Link className="font-medium text-brand underline-offset-4 hover:underline" href={`/assets/fixed-assets/${line.asset_id}`}>{line.number} · <bdi>{line.name}</bdi></Link>
                {formatCents(line.amount)}
              </li>
            ))}
          </ul>
        )}
        actions={(run) => [
          !!run.journal_entry_id && { icon: 'menu_book', label: t('Journal entry'), href: `/accounting/journal-entries/${run.journal_entry_id}` },
          run.id === summary?.last_run_id && hasPermission('manage-journals') && { icon: 'undo', label: t('Undo'), danger: true, pending: undo.isPending, onSelect: () => handleUndo(run) },
        ]}
      />
    </div>
  );
}
