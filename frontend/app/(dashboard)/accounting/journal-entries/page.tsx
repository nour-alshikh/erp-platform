'use client';

import Link from 'next/link';
import { useJournalEntries, useDeleteJournalEntry, usePostJournalEntry } from '@/lib/hooks/useAccounting';
import { formatCents } from '@/lib/utils/money';
import { t, term } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { buttonVariants } from '@/components/ui/button';
import { PermissionGate } from '@/components/layout/PermissionGate';
import { Badge } from '@/components/ui/badge';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow, TableEmpty,
} from '@/components/ui/table';
import { apiError } from '@/components/forms';
import { toast } from 'sonner';
import { FilterSelect, ListFilters, ListPager } from '@/components/lists';
import { useListState } from '@/lib/hooks/useList';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';

const statusVariant: Record<string, 'default' | 'secondary'> = {
  draft:  'secondary',
  posted: 'default',
};

export default function JournalEntriesPage() {
  const list = useListState('status', 'type', 'date_from', 'date_to');
  const entries = useJournalEntries(list.filters);
  const deleteMutation = useDeleteJournalEntry();
  const postMutation   = usePostJournalEntry();

  function handleDelete(id: number) {
    if (!confirm(t('Delete this journal entry?'))) return;
    deleteMutation.mutate(id, {
      onSuccess: () => toast.success(t('Entry deleted')),
      onError:   (e: any) => toast.error(apiError(e, t('Delete failed'))),
    });
  }

  function handlePost(id: number) {
    postMutation.mutate(id, {
      onSuccess: () => toast.success(t('Entry posted')),
      onError:   (e: any) => toast.error(apiError(e, t('Post failed'))),
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t('Journal Entries')}</h1>
        <PermissionGate permission="create-accounting">
          <Link href="/accounting/journal-entries/new" className={buttonVariants()}>
            <Icon name="post_add" />{t('New Entry')}
          </Link>
        </PermissionGate>
      </div>

      <ListFilters list={list} dates exportName="journal-entries" placeholder={t('Reference or description')}>
        <FilterSelect list={list} name="status" all={t('All statuses')} values={['draft', 'posted']} />
        <FilterSelect list={list} name="type" all={t('All types')} values={['manual', 'sale', 'purchase', 'payment', 'pos']} />
      </ListFilters>

      {entries.isLoading ? (
        <TableSkeleton />
      ) : (
        <div className="rounded-xl border bg-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Date')}</TableHead>
                <TableHead>{t('Reference')}</TableHead>
                <TableHead>{t('Description')}</TableHead>
                <TableHead>{t('Type')}</TableHead>
                <TableHead className="text-end">{t('Debit')}</TableHead>
                <TableHead className="text-end">{t('Credit')}</TableHead>
                <TableHead>{t('Status')}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {entries.data?.data.length ? (
                entries.data.data.map((entry: any) => (
                  <TableRow key={entry.id}>
                    <TableCell>{formatDate(entry.date)}</TableCell>
                    <TableCell className="font-mono text-sm">
                      <Link href={`/accounting/journal-entries/${entry.id}`} className="font-medium text-brand underline-offset-4 hover:underline">
                        {entry.reference ?? `#${entry.id}`}
                      </Link>
                    </TableCell>
                    <TableCell className="max-w-[200px] truncate">{entry.description ?? '—'}</TableCell>
                    <TableCell className="capitalize">{term(entry.type)}</TableCell>
                    <TableCell className="text-end font-mono">
                      {formatCents(entry.total_debit ?? 0)}
                    </TableCell>
                    <TableCell className="text-end font-mono">
                      {formatCents(entry.total_credit ?? 0)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusVariant[entry.status] ?? 'secondary'}>
                        {term(entry.status)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-end">
                      {entry.status === 'draft' && (
                        <div className="flex justify-end gap-2">
                          <PermissionGate permission="manage-journals">
                            <IconButton icon="publish" label={t('Post')} variant="secondary" onClick={() => handlePost(entry.id)} pending={postMutation.isPending} />
                          </PermissionGate>
                          <PermissionGate permission="delete-accounting">
                            <IconButton icon="delete" label={t('Delete')} variant="danger" onClick={() => handleDelete(entry.id)} pending={deleteMutation.isPending} />
                          </PermissionGate>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableEmpty colSpan={8}>
                    {list.filtered ? t('Nothing matches the filters.') : t('No journal entries found.')}
                  </TableEmpty>
              )}
            </TableBody>
          </Table>
        </div>
      )}
      <ListPager list={list} query={entries} />
    </div>
  );
}
