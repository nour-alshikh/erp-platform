'use client';

import Link from 'next/link';
import { useQuotations, useConvertQuotation } from '@/lib/hooks/useSales';
import { formatCents } from '@/lib/utils/money';
import { t, term } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { PdfButton } from '@/components/PdfButton';
import { Button, buttonVariants } from '@/components/ui/button';
import { PermissionGate } from '@/components/layout/PermissionGate';
import { Badge } from '@/components/ui/badge';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { apiError } from '@/components/forms';
import { toast } from 'sonner';
import { FilterSelect, ListFilters, ListPager } from '@/components/lists';
import { useListState } from '@/lib/hooks/useList';

const statusVariant: Record<string, 'default' | 'secondary' | 'outline'> = {
  draft:    'secondary',
  accepted: 'default',
  sent:     'outline',
};

export default function QuotationsPage() {
  const list = useListState('status', 'date_from', 'date_to');
  const quotations = useQuotations(list.filters);
  const convertMutation = useConvertQuotation();

  function handleConvert(id: number) {
    if (!confirm(t('Convert this quotation to a Sales Order?'))) return;
    convertMutation.mutate(id, {
      onSuccess: () => toast.success(t('Sales order created')),
      onError: (e: any) => toast.error(apiError(e, t('Failed'))),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t('Quotations')}</h1>
        <PermissionGate permission="create-sales">
          <Link href="/sales/quotations/new" className={buttonVariants()}>
            {t('+ New Quotation')}
          </Link>
        </PermissionGate>
      </div>

      <ListFilters list={list} dates exportName="quotations" placeholder={t('Number or customer')}>
        <FilterSelect list={list} name="status" all={t('All statuses')} values={['draft', 'accepted']} />
      </ListFilters>

      {quotations.isLoading ? (
        <p className="text-muted-foreground">{t('Loading…')}</p>
      ) : (
        <div className="border rounded-lg overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>#</TableHead>
                <TableHead>{t('Customer')}</TableHead>
                <TableHead>{t('Date')}</TableHead>
                <TableHead>{t('Valid Until')}</TableHead>
                <TableHead>{t('Status')}</TableHead>
                <TableHead className="text-end">{t('Total')}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {quotations.data?.data.length ? quotations.data.data.map((q: any) => (
                <TableRow key={q.id}>
                  <TableCell className="font-mono text-sm">{q.id}</TableCell>
                  <TableCell className="font-medium">{q.customer?.name ?? '—'}</TableCell>
                  <TableCell className="text-sm">{formatDate(q.date)}</TableCell>
                  <TableCell className="text-sm">{formatDate(q.valid_until)}</TableCell>
                  <TableCell>
                    <Badge variant={statusVariant[q.status] ?? 'secondary'}>{term(q.status)}</Badge>
                  </TableCell>
                  <TableCell className="text-end font-semibold">{formatCents(q.total, q.currency)}</TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <PdfButton size="sm" variant="ghost" document={{ type: 'quotation', source_id: q.id }} />
                      {q.status === 'draft' && (
                        <PermissionGate permission="manage-invoices">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleConvert(q.id)}
                            disabled={convertMutation.isPending}
                          >
                            {t('→ Order')}
                          </Button>
                        </PermissionGate>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              )) : (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                    {list.filtered ? t('Nothing matches the filters.') : t('No quotations yet.')}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}
      <ListPager list={list} query={quotations} />
    </div>
  );
}
