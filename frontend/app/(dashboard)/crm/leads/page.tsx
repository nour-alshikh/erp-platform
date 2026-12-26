'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LEAD_SOURCES, type LeadStatus } from '@/lib/api/crm';
import { useLeads } from '@/lib/hooks/useCrm';
import { useListState } from '@/lib/hooks/useList';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { t, term } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { AssigneeFilter } from '@/components/crm/AssigneeFilter';
import { LeadForm, sourceName } from '@/components/crm/CrmForms';
import { FilterSelect, ListFilters, ListPager } from '@/components/lists';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableEmpty } from '@/components/ui/table';
import { Icon } from '@/components/ui/icon';

const variant: Record<LeadStatus, 'default' | 'secondary' | 'outline' | 'destructive'> = {
  new: 'outline', contacted: 'secondary', converted: 'default', lost: 'destructive',
};

export default function LeadsPage() {
  const list = useListState('status', 'source', 'assigned_to', 'date_from', 'date_to');
  const leads = useLeads(list.filters);
  const router = useRouter();
  const { hasPermission } = usePermissions();
  const [adding, setAdding] = useState(false);
  const rows = leads.data?.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t('Leads')}</h1>
        {hasPermission('create-sales') && !adding && <Button onClick={() => setAdding(true)}><Icon name="person_add" />{t('New Lead')}</Button>}
      </div>
      {adding && <LeadForm onClose={() => setAdding(false)} onSaved={(lead) => router.push(`/crm/leads/${lead.id}`)} />}

      <ListFilters list={list} dates exportName="leads" placeholder={t('Name, company, phone or email')}>
        <FilterSelect list={list} name="status" all={t('All statuses')} values={['new', 'contacted', 'converted', 'lost']} />
        <FilterSelect list={list} name="source" all={t('All sources')} options={LEAD_SOURCES.map((s) => ({ value: s, label: sourceName(s) }))} />
        <AssigneeFilter list={list} />
      </ListFilters>

      {leads.isLoading ? (
        <TableSkeleton />
      ) : (
        <div className="rounded-xl border bg-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Name')}</TableHead>
                <TableHead>{t('Company')}</TableHead>
                <TableHead>{t('Phone')}</TableHead>
                <TableHead>{t('How they found us')}</TableHead>
                <TableHead>{t('Status')}</TableHead>
                <TableHead>{t('Responsible')}</TableHead>
                <TableHead>{t('Added on')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows?.length ? rows.map((l) => (
                <TableRow key={l.id}>
                  <TableCell className="font-medium"><Link href={`/crm/leads/${l.id}`} className="font-medium text-brand underline-offset-4 hover:underline"><bdi>{l.name}</bdi></Link></TableCell>
                  <TableCell><bdi>{l.company_name ?? '—'}</bdi></TableCell>
                  <TableCell><bdi dir="ltr">{l.phone ?? '—'}</bdi></TableCell>
                  <TableCell>{sourceName(l.source)}</TableCell>
                  <TableCell><Badge variant={variant[l.status]}>{term(l.status)}</Badge></TableCell>
                  <TableCell><bdi>{l.assigned_to?.name ?? '—'}</bdi></TableCell>
                  <TableCell>{formatDate(l.created_on)}</TableCell>
                </TableRow>
              )) : (
                <TableEmpty colSpan={7}>
                    {list.filtered ? t('Nothing matches the filters.') : t('No leads yet. Add anyone who asked about your products and has not bought yet.')}
                  </TableEmpty>
              )}
            </TableBody>
          </Table>
        </div>
      )}
      <ListPager list={list} query={leads} />
    </div>
  );
}
