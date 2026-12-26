'use client';

import Link from 'next/link';
import { useAssetSummary, useAssets } from '@/lib/hooks/useAssets';
import { useBranches } from '@/lib/hooks/useBranches';
import { useListState } from '@/lib/hooks/useList';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { t } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { formatCents } from '@/lib/utils/money';
import type { AssetCategory } from '@/lib/api/assets';
import { categoryLabel } from '@/components/assets/AssetFields';
import { DepreciationDue } from '@/components/assets/DepreciationDue';
import { FilterSelect } from '@/components/lists';
import { StatusBadge } from '@/components/ui/status-badge';
import { buttonVariants } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { StatCard } from '@/components/ui/stat-card';
import { DataTable } from '@/components/DataTable';

export default function FixedAssetsPage() {
  const list = useListState('status', 'category', 'branch_id', 'date_from', 'date_to');
  const assets = useAssets(list.filters);
  const { data: summary } = useAssetSummary();
  const { data: branches } = useBranches();
  const { hasPermission } = usePermissions();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t('Fixed Assets')}</h1>
        <div className="flex gap-2">
          <Link href="/assets/depreciation" className={buttonVariants({ variant: 'outline' })}><Icon name="trending_down" />{t('Depreciation')}</Link>
          {hasPermission('manage-journals') && <Link href="/assets/fixed-assets/new" className={buttonVariants()}><Icon name="add_circle" />{t('New Asset')}</Link>}
        </div>
      </div>

      {summary && summary.count > 0 && (
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard label={t('Cost of assets in use')} value={formatCents(summary.cost)} icon="payments" tone="blue" />
          <StatCard label={t('Depreciated until now')} value={formatCents(summary.accumulated)} icon="trending_down" tone="orange" />
          <StatCard label={t('Book value')} value={formatCents(summary.book_value)} icon="balance" tone="indigo" />
        </div>
      )}
      <DepreciationDue />

      <DataTable
        list={list} query={assets} dates exportName="fixed-assets" placeholder={t('Number, name or serial number')}
        empty={t('No assets yet. Add cars, computers, furniture and anything else the company uses for years.')}
        filters={<>
          <FilterSelect list={list} name="category" all={t('All categories')}
            options={(Object.keys(categoryLabel) as AssetCategory[]).map((c) => ({ value: c, label: t(categoryLabel[c]) }))} />
          <FilterSelect list={list} name="status" all={t('All statuses')} values={['active', 'sold', 'scrapped', 'cancelled']} />
          {!!branches?.length && <FilterSelect list={list} name="branch_id" all={t('All branches')} options={branches.map((b) => ({ value: b.id, label: b.name }))} />}
        </>}
        columns={[
          { label: t('Number'), sort: 'number', card: 'subtitle', cell: (a) => <Link href={`/assets/fixed-assets/${a.id}`} className="font-medium text-brand underline-offset-4 hover:underline">{a.number}</Link> },
          { label: t('Name'), sort: 'name', card: 'title', cell: (a) => <bdi className="font-medium">{a.name}</bdi> },
          { label: t('Category'), sort: 'category', cell: (a) => t(categoryLabel[a.category]) },
          { label: t('Purchase date'), sort: 'purchase_date', cell: (a) => formatDate(a.purchase_date) },
          { label: t('Status'), sort: 'status', card: 'badge', cell: (a) => <StatusBadge status={a.status} /> },
          { label: t('Cost'), sort: 'cost', end: true, cell: (a) => formatCents(a.cost) },
          { label: t('Monthly depreciation'), end: true, cell: (a) => (a.status === 'active' && a.life_months ? formatCents(a.monthly_depreciation) : null) },
          { label: t('Book value'), sort: 'book_value', end: true, cell: (a) => a.status === 'active' && <span className="font-medium">{formatCents(a.book_value)}</span> },
        ]}
        actions={(a) => [{ icon: 'visibility', label: t('View'), href: `/assets/fixed-assets/${a.id}` }]}
      />
    </div>
  );
}
