'use client';

import { Skeleton } from '@/components/ui/skeleton';
import { ButtonSkeleton, TextSkeleton, Waiting } from '@/components/ui/skeletons';
import { FOLLOW_UP_TYPES } from '@/lib/api/crm';
import { useAuth } from '@/lib/hooks/useAuth';
import { useCrmUsers, useFollowUps } from '@/lib/hooks/useCrm';
import { useListState } from '@/lib/hooks/useList';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { FollowUpItem } from '@/components/crm/FollowUps';
import { SelectField } from '@/components/forms';
import { FilterSelect, ListFilters, ListPager } from '@/components/lists';
import { cardStyles } from '@/components/ui/card';

export default function FollowUpsPage() {
  const list = useListState('when', 'type', 'assigned_to', 'date_from', 'date_to');
  const { user } = useAuth();
  const { data: users = [] } = useCrmUsers();
  // The user's own, until they ask for someone else's.
  const who = list.filters.assigned_to ?? String(user?.id ?? '');
  const followUps = useFollowUps({ ...list.filters, assigned_to: who === 'all' ? undefined : who });
  const rows = followUps.data?.data;

  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="text-2xl font-bold">{t('Follow-ups')}</h1>

      <ListFilters list={list} dates placeholder={t('Name or notes')}>
        <FilterSelect list={list} name="when" all={t('All planned')} options={[
          { value: 'due', label: t('Today and late') }, { value: 'overdue', label: t('Late') },
          { value: 'upcoming', label: t('After today') }, { value: 'done', label: t('Done') },
        ]} />
        <FilterSelect list={list} name="type" all={t('All types')} values={[...FOLLOW_UP_TYPES]} />
        <SelectField className="w-auto max-w-52" aria-label={t('Responsible')} value={who}
          onChange={(e) => list.set({ assigned_to: e.target.value === String(user?.id) ? '' : e.target.value })}>
          {user && <option value={user.id}>{t('Mine')}</option>}
          <option value="all">{t('Everyone')}</option>
          {users.filter((u) => u.id !== user?.id).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </SelectField>
      </ListFilters>

      {followUps.isLoading ? (
        <Waiting className={cn(cardStyles, 'divide-y')}>
          {['w-40', 'w-56', 'w-48', 'w-60'].map((width) => (
            <div key={width} className="flex flex-wrap items-start justify-between gap-3 p-4">
              <div className="space-y-1"><div className="flex gap-2"><Skeleton className="h-6 w-16" /><TextSkeleton line="h-6" className="w-24" /></div><TextSkeleton className={width} /><TextSkeleton className="w-32" /></div>
              <div className="flex gap-1"><ButtonSkeleton className="h-9 w-20" /><ButtonSkeleton className="h-9 w-20" /></div>
            </div>
          ))}
        </Waiting>
      ) : rows?.length ? (
        <ul className={cn(cardStyles, 'divide-y')}>{rows.map((f) => <FollowUpItem key={f.id} followUp={f} about />)}</ul>
      ) : (
        <p className={cn(cardStyles, 'p-8 text-center text-sm text-muted-foreground')}>
          {list.filtered ? t('Nothing matches the filters.') : t('Nothing planned for you. Plan follow-ups from the page of a lead or an opportunity.')}
        </p>
      )}
      <ListPager list={list} query={followUps} />
    </div>
  );
}
