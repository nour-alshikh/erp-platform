'use client';

import { Presence } from '@/components/ui/presence';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { OPEN_STAGES } from '@/lib/api/crm';
import { useCrmSummary, useOpportunities } from '@/lib/hooks/useCrm';
import { useListState } from '@/lib/hooks/useList';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { t, term } from '@/lib/i18n';
import { formatCents, formatNumber } from '@/lib/utils/money';
import { cn } from '@/lib/utils';
import { AssigneeFilter } from '@/components/crm/AssigneeFilter';
import { OpportunityForm } from '@/components/crm/CrmForms';
import { opportunityColumns } from '@/components/crm/OpportunityTable';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { cardButtonStyles, cardStyles } from '@/components/ui/card';
import { DataTable } from '@/components/DataTable';
import { TextSkeleton } from '@/components/ui/skeletons';

const OPEN = OPEN_STAGES.join();

export default function OpportunitiesPage() {
  const list = useListState('stage', 'assigned_to', 'date_from', 'date_to');
  const opportunities = useOpportunities(list.filters);
  const { data: summary } = useCrmSummary(list.filters.assigned_to);
  const router = useRouter();
  const { hasPermission } = usePermissions();
  const [adding, setAdding] = useState(false);

  const cards = summary && [
    { stage: OPEN, label: t('All open'), count: summary.open_count, amount: summary.open_amount },
    ...summary.stages.map((s) => ({
      ...s, label: s.stage === 'won' ? t('Won this month') : s.stage === 'lost' ? t('Lost this month') : term(s.stage),
    })),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t('Opportunities')}</h1>
        {hasPermission('create-sales') && <Button onClick={() => setAdding(true)}><Icon name="add_circle" />{t('New Opportunity')}</Button>}
      </div>
      <Presence>{adding && <OpportunityForm onClose={() => setAdding(false)} onSaved={(o) => router.push(`/crm/opportunities/${o.id}`)} />}</Presence>

      {/* Each card shows its opportunities, and again to show all. */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
        {!cards && Array.from({ length: 7 }, (_, i) => <div key={i} className={cn(cardStyles, 'p-3')}><TextSkeleton className="w-20" /><TextSkeleton line="h-7" className="h-5 w-24" /></div>)}
        {cards?.map((c) => {
          const chosen = list.filters.stage === c.stage;
          return (
            <button key={c.stage} aria-pressed={chosen} onClick={() => list.set({ stage: chosen ? '' : c.stage })}
              className={cn(cardButtonStyles, 'flex flex-col justify-between p-3')}>
              <span className="flex items-center justify-between gap-2 text-sm text-muted-foreground">{c.label}<span>{formatNumber(c.count)}</span></span>
              <span className="block truncate text-lg font-bold">{formatCents(c.amount)}</span>
            </button>
          );
        })}
      </div>

      <DataTable
        list={list} query={opportunities} columns={opportunityColumns()} dates exportName="opportunities" placeholder={t('Opportunity, customer or lead')}
        empty={t('No opportunities yet. Add one for each sale you hope to make.')}
        filters={<AssigneeFilter list={list} />}
        actions={(o) => [{ icon: 'visibility', label: t('View'), href: `/crm/opportunities/${o.id}` }]}
      />
    </div>
  );
}
