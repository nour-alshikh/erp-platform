'use client';

import Link from 'next/link';
import { useJournalEntries, useDeleteJournalEntry, usePostJournalEntry } from '@/lib/hooks/useAccounting';
import { formatCents } from '@/lib/utils/money';
import { t, term } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { buttonVariants } from '@/components/ui/button';
import { PermissionGate } from '@/components/layout/PermissionGate';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { apiError } from '@/components/forms';
import { toast } from 'sonner';
import { FilterSelect, ListFilters, ListPager } from '@/components/lists';
import { useListState } from '@/lib/hooks/useList';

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
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t('Journal Entries')}</h1>
        <PermissionGate permission="create-accounting">
          <Link href="/accounting/journal-entries/new" className={buttonVariants()}>
            {t('New Entry')}
          </Link>
        </PermissionGate>
      </div>

      <ListFilters list={list} dates exportName="journal-entries" placeholder={t('Reference or description')}>
        <FilterSelect list={list} name="status" all={t('All statuses')} values={['draft', 'posted']} />
        <FilterSelect list={list} name="type" all={t('All types')} values={['manual', 'sale', 'purchase', 'payment', 'pos']} />
      </ListFilters>

      {entries.isLoading ? (
        <p className="text-muted-foreground">{t('Loading…')}</p>
      ) : (
        <div className="border rounded-lg overflow-hidden">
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
                      <Link href={`/accounting/journal-entries/${entry.id}`} className="underline underline-offset-4">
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
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handlePost(entry.id)}
                              disabled={postMutation.isPending}
                            >
                              {t('Post')}
                            </Button>
                          </PermissionGate>
                          <PermissionGate permission="delete-accounting">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-destructive hover:text-destructive"
                              onClick={() => handleDelete(entry.id)}
                              disabled={deleteMutation.isPending}
                            >
                              {t('Delete')}
                            </Button>
                          </PermissionGate>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-muted-foreground py-8">
                    {list.filtered ? t('Nothing matches the filters.') : t('No journal entries found.')}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}
      <ListPager list={list} query={entries} />
    </div>
  );
}
