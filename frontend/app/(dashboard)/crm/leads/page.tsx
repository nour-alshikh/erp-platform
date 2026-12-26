'use client';

import { Presence } from '@/components/ui/presence';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LEAD_SOURCES } from '@/lib/api/crm';
import { useLeads } from '@/lib/hooks/useCrm';
import { useListState } from '@/lib/hooks/useList';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { t } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { AssigneeFilter } from '@/components/crm/AssigneeFilter';
import { LeadForm, sourceName } from '@/components/crm/CrmForms';
import { FilterSelect } from '@/components/lists';
import { StatusBadge } from '@/components/ui/status-badge';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { DataTable } from '@/components/DataTable';

export default function LeadsPage() {
  const list = useListState('status', 'source', 'assigned_to', 'date_from', 'date_to');
  const leads = useLeads(list.filters);
  const router = useRouter();
  const { hasPermission } = usePermissions();
  const [adding, setAdding] = useState(false);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t('Leads')}</h1>
        {hasPermission('create-sales') && <Button onClick={() => setAdding(true)}><Icon name="person_add" />{t('New Lead')}</Button>}
      </div>
      <Presence>{adding && <LeadForm onClose={() => setAdding(false)} onSaved={(lead) => router.push(`/crm/leads/${lead.id}`)} />}</Presence>

      <DataTable
        list={list} query={leads} dates exportName="leads" placeholder={t('Name, company, phone or email')}
        empty={t('No leads yet. Add anyone who asked about your products and has not bought yet.')}
        filters={<>
          <FilterSelect list={list} name="status" all={t('All statuses')} values={['new', 'contacted', 'converted', 'lost']} />
          <FilterSelect list={list} name="source" all={t('All sources')} options={LEAD_SOURCES.map((s) => ({ value: s, label: sourceName(s) }))} />
          <AssigneeFilter list={list} />
        </>}
        columns={[
          { label: t('Name'), sort: 'name', cell: (l) => <Link href={`/crm/leads/${l.id}`} className="font-medium text-brand underline-offset-4 hover:underline"><bdi>{l.name}</bdi></Link> },
          { label: t('Company'), sort: 'company_name', card: 'subtitle', cell: (l) => l.company_name && <bdi>{l.company_name}</bdi> },
          { label: t('Phone'), sort: 'phone', cell: (l) => l.phone && <bdi dir="ltr">{l.phone}</bdi> },
          { label: t('How they found us'), sort: 'source', cell: (l) => sourceName(l.source) },
          { label: t('Status'), sort: 'status', card: 'badge', cell: (l) => <StatusBadge status={l.status} /> },
          { label: t('Responsible'), sort: 'assignedTo.name', cell: (l) => l.assigned_to && <bdi>{l.assigned_to.name}</bdi> },
          { label: t('Added on'), sort: 'created_at', cell: (l) => formatDate(l.created_on) },
        ]}
        actions={(l) => [{ icon: 'visibility', label: t('View'), href: `/crm/leads/${l.id}` }]}
      />
    </div>
  );
}
