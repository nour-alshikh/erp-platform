'use client';

import Link from 'next/link';
import { useAssetSummary, useAssets } from '@/lib/hooks/useAssets';
import { useBranches } from '@/lib/hooks/useBranches';
import { useListState } from '@/lib/hooks/useList';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { t, term } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { formatCents } from '@/lib/utils/money';
import type { AssetCategory } from '@/lib/api/assets';
import { categoryLabel } from '@/components/assets/AssetFields';
import { DepreciationDue } from '@/components/assets/DepreciationDue';
import { FilterSelect, ListFilters, ListPager } from '@/components/lists';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableEmpty } from '@/components/ui/table';
import { Icon } from '@/components/ui/icon';

export default function FixedAssetsPage() {
  const list = useListState('status', 'category', 'branch_id', 'date_from', 'date_to');
  const assets = useAssets(list.filters);
  const { data: summary } = useAssetSummary();
  const { data: branches } = useBranches();
  const { hasPermission } = usePermissions();
  const rows = assets.data?.data;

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
        <dl className="grid gap-4 sm:grid-cols-3">
          {([[t('Cost of assets in use'), summary.cost], [t('Depreciated until now'), summary.accumulated], [t('Book value'), summary.book_value]] as const).map(([label, value]) => (
            <div key={label} className="border rounded-xl p-4 bg-card">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="text-2xl font-bold">{formatCents(value)}</dd>
            </div>
          ))}
        </dl>
      )}
      <DepreciationDue />

      <ListFilters list={list} dates exportName="fixed-assets" placeholder={t('Number, name or serial number')}>
        <FilterSelect list={list} name="category" all={t('All categories')}
          options={(Object.keys(categoryLabel) as AssetCategory[]).map((c) => ({ value: c, label: t(categoryLabel[c]) }))} />
        <FilterSelect list={list} name="status" all={t('All statuses')} values={['active', 'sold', 'scrapped', 'cancelled']} />
        {!!branches?.length && <FilterSelect list={list} name="branch_id" all={t('All branches')} options={branches.map((b) => ({ value: b.id, label: b.name }))} />}
      </ListFilters>

      {assets.isLoading ? (
        <TableSkeleton />
      ) : (
        <div className="rounded-xl border bg-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Number')}</TableHead>
                <TableHead>{t('Name')}</TableHead>
                <TableHead>{t('Category')}</TableHead>
                <TableHead>{t('Purchase date')}</TableHead>
                <TableHead>{t('Status')}</TableHead>
                <TableHead className="text-end">{t('Cost')}</TableHead>
                <TableHead className="text-end">{t('Monthly depreciation')}</TableHead>
                <TableHead className="text-end">{t('Book value')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows?.length ? rows.map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="font-mono text-sm">
                    <Link href={`/assets/fixed-assets/${a.id}`} className="font-medium text-brand underline-offset-4 hover:underline">{a.number}</Link>
                  </TableCell>
                  <TableCell className="font-medium"><bdi>{a.name}</bdi></TableCell>
                  <TableCell>{t(categoryLabel[a.category])}</TableCell>
                  <TableCell>{formatDate(a.purchase_date)}</TableCell>
                  <TableCell><Badge variant={a.status === 'active' ? 'default' : a.status === 'cancelled' ? 'destructive' : 'secondary'}>{term(a.status)}</Badge></TableCell>
                  <TableCell className="text-end">{formatCents(a.cost)}</TableCell>
                  <TableCell className="text-end">{a.status === 'active' && a.life_months ? formatCents(a.monthly_depreciation) : '—'}</TableCell>
                  <TableCell className="text-end font-medium">{a.status === 'active' ? formatCents(a.book_value) : '—'}</TableCell>
                </TableRow>
              )) : (
                <TableEmpty colSpan={8}>
                    {list.filtered ? t('Nothing matches the filters.') : t('No assets yet. Add cars, computers, furniture and anything else the company uses for years.')}
                  </TableEmpty>
              )}
            </TableBody>
          </Table>
        </div>
      )}
      <ListPager list={list} query={assets} />
    </div>
  );
}
