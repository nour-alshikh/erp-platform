'use client';

import Link from 'next/link';
import type { ReturnModule } from '@/lib/api/returns';
import { useReturns } from '@/lib/hooks/useReturns';
import { formatCents } from '@/lib/utils/money';
import { t } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { DocumentAmount } from '@/components/CurrencyFields';
import { ListFilters, ListPager } from '@/components/lists';
import { useListState } from '@/lib/hooks/useList';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { returnLabel } from './labels';

export function ReturnList({ module }: { module: ReturnModule }) {
  const label = returnLabel[module];
  const list = useListState('date_from', 'date_to');
  const returns = useReturns(module, list.filters);
  const rows = returns.data?.data;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t(label.title)}</h1>
      <ListFilters list={list} dates exportName={module === 'sales' ? 'sales-returns' : 'purchase-returns'} placeholder={t(label.search)} />
      {returns.isLoading ? (
        <p className="text-muted-foreground">{t('Loading…')}</p>
      ) : (
        <div className="border rounded-lg overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Number')}</TableHead>
                <TableHead>{t('Date')}</TableHead>
                <TableHead>{t(label.party)}</TableHead>
                <TableHead>{t(label.document)}</TableHead>
                <TableHead className="text-end">{t('Total')}</TableHead>
                <TableHead className="text-end">{t('Credit left')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows?.length ? rows.map((n) => (
                <TableRow key={n.id} className={n.cancelled_on ? 'opacity-60' : ''}>
                  <TableCell className="font-mono text-sm">
                    <Link href={`${label.path}/${n.id}`} className="underline underline-offset-4">{n.number}</Link>
                    {n.cancelled_on && <Badge variant="destructive" className="ms-2 font-sans">{t('Cancelled')}</Badge>}
                  </TableCell>
                  <TableCell>{formatDate(n.date)}</TableCell>
                  <TableCell className="font-medium">{n.party?.name ?? '—'}</TableCell>
                  <TableCell className="font-mono text-sm">{n.document_number ?? '—'}</TableCell>
                  <TableCell className="text-end"><DocumentAmount cents={n.total} currency={n.currency} base={n.base_total} /></TableCell>
                  <TableCell className="text-end font-medium">{n.remaining ? formatCents(n.remaining, n.currency) : '—'}</TableCell>
                </TableRow>
              )) : (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground py-8">{list.filtered ? t('Nothing matches the filters.') : t(label.empty)}</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}
      <ListPager list={list} query={returns} />
    </div>
  );
}
