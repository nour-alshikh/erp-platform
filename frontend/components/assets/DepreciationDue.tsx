'use client';

import { useState } from 'react';
import { confirm } from '@/components/ui/confirm';
import { toast } from 'sonner';
import { useAssetSummary, useDepreciate } from '@/lib/hooks/useAssets';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { t } from '@/lib/i18n';
import { monthName } from '@/lib/utils/dates';
import { formatCents } from '@/lib/utils/money';
import { apiError } from '@/components/forms';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Notice } from '@/components/ui/notice';

export const monthOf = (date: string) => monthName({ year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)) });

/** Finished months whose depreciation was not recorded, with a button that records them. Nothing when there are none. */
export function DepreciationDue() {
  const { data: summary } = useAssetSummary();
  const { hasPermission } = usePermissions();
  const depreciate = useDepreciate();
  const [all, setAll] = useState(false);
  const due = summary?.due ?? [];

  if (!due.length) return null;

  const last = due[due.length - 1].month;
  const shown = all ? due : due.slice(0, 6);

  async function handleRecord() {
    if (!(await confirm({
      title: t('Record depreciation up to {month}?', { month: monthOf(last) }),
      text: t('An entry is posted for each month: {total} in all.', { total: formatCents(due.reduce((sum, d) => sum + d.amount, 0)) }),
      action: t('Record it'), icon: 'trending_down',
    }))) return;
    depreciate.mutate(last.slice(0, 7), {
      onSuccess: () => toast.success(t('Depreciation recorded up to {month}', { month: monthOf(last) })),
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <Notice tone="warning" title={t('Depreciation not recorded yet')}>
      <ul className="grid gap-x-8 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((d) => <li key={d.month} className="flex justify-between gap-4"><span>{monthOf(d.month)}</span><span className="font-medium">{formatCents(d.amount)}</span></li>)}
      </ul>
      <div className="flex flex-wrap gap-2 pt-2">
        {hasPermission('manage-journals') && (
          <Button onClick={handleRecord} pending={depreciate.isPending}>
            <Icon name="trending_down" />
            {depreciate.isPending ? t('Saving…') : t('Record depreciation up to {month}', { month: monthOf(last) })}
          </Button>
        )}
        {due.length > shown.length && <Button variant="ghost" onClick={() => setAll(true)}><Icon name="date_range" />{t('Show all months')}</Button>}
      </div>
    </Notice>
  );
}
