'use client';

import Link from 'next/link';
import { useJournalEntries, useDeleteJournalEntry, usePostJournalEntry } from '@/lib/hooks/useAccounting';
import { formatCents } from '@/lib/utils/money';
import { confirm } from '@/components/ui/confirm';
import { t, term } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { buttonVariants } from '@/components/ui/button';
import { PermissionGate } from '@/components/layout/PermissionGate';
import { StatusBadge } from '@/components/ui/status-badge';
import { apiError } from '@/components/forms';
import { toast } from 'sonner';
import { FilterSelect } from '@/components/lists';
import { useListState } from '@/lib/hooks/useList';
import { Icon } from '@/components/ui/icon';
import { DataTable } from '@/components/DataTable';
import { usePermissions } from '@/lib/hooks/usePermissions';

export default function JournalEntriesPage() {
  const { hasPermission } = usePermissions();
  const list = useListState('status', 'type', 'date_from', 'date_to');
  const entries = useJournalEntries(list.filters);
  const deleteMutation = useDeleteJournalEntry();
  const postMutation   = usePostJournalEntry();

  async function handleDelete(id: number) {
    if (!(await confirm({ title: t('Delete this journal entry?'), text: t('This cannot be undone.'), action: t('Delete'), icon: 'delete', danger: true }))) return;
    deleteMutation.mutate(id, {
      onSuccess: () => toast.success(t('Entry deleted')),
      onError:   (e: any) => toast.error(apiError(e, t('Delete failed'))),
    });
  }

  async function handlePost(id: number) {
    if (!(await confirm({ title: t('Post this journal entry?'), text: t('It cannot be edited or deleted afterwards.'), action: t('Post'), icon: 'task_alt' }))) return;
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

      <DataTable
        list={list} query={entries} dates exportName="journal-entries" placeholder={t('Reference or description')}
        empty={t('No journal entries found.')}
        filters={<>
          <FilterSelect list={list} name="status" all={t('All statuses')} values={['draft', 'posted']} />
          <FilterSelect list={list} name="type" all={t('All types')} values={['manual', 'sale', 'purchase', 'payment', 'pos']} />
        </>}
        columns={[
          { label: t('Date'), sort: 'date', cell: (e) => formatDate(e.date) },
          { label: t('Reference'), sort: 'reference', card: 'title', cell: (e) => <Link href={`/accounting/journal-entries/${e.id}`} className="font-medium text-brand underline-offset-4 hover:underline">{e.reference ?? `#${e.id}`}</Link> },
          { label: t('Description'), sort: 'description', card: 'subtitle', className: 'max-w-64 truncate', cell: (e) => e.description },
          { label: t('Type'), sort: 'type', cell: (e) => term(e.type) },
          { label: t('Debit'), sort: 'total_debit', end: true, cell: (e) => formatCents(e.total_debit ?? 0) },
          { label: t('Credit'), sort: 'total_debit', end: true, cell: (e) => formatCents(e.total_credit ?? 0) },
          { label: t('Status'), sort: 'status', card: 'badge', cell: (e) => <StatusBadge status={e.status} /> },
        ]}
        actions={(e) => (e.status === 'draft' ? [
          hasPermission('manage-journals') && { icon: 'publish', label: t('Post'), pending: postMutation.isPending, onSelect: () => handlePost(e.id) },
          hasPermission('delete-accounting') && { icon: 'delete', label: t('Delete'), danger: true, pending: deleteMutation.isPending, onSelect: () => handleDelete(e.id) },
        ] : [])}
      />
    </div>
  );
}
