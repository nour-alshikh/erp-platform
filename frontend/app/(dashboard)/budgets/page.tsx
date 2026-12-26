'use client';

import Link from 'next/link';
import { toast } from 'sonner';
import type { Budget } from '@/lib/api/budgets';
import { useBudgets, useDeleteBudget } from '@/lib/hooks/useBudgets';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { t } from '@/lib/i18n';
import { formatCents } from '@/lib/utils/money';
import { apiError } from '@/components/forms';
import { buttonVariants } from '@/components/ui/button';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableEmpty } from '@/components/ui/table';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';

export default function BudgetsPage() {
  const { data: budgets, isLoading } = useBudgets();
  const { hasPermission } = usePermissions();
  const remove = useDeleteBudget();

  function handleDelete(budget: Budget) {
    if (!confirm(t('Delete the budget of {year}?', { year: budget.year }))) return;
    remove.mutate(budget.id, { onSuccess: () => { toast.success(t('Budget deleted')); }, onError: (err) => { toast.error(apiError(err)); } });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t('Budgets')}</h1>
        {hasPermission('create-accounting') && <Link href="/budgets/new" className={buttonVariants()}><Icon name="post_add" />{t('New Budget')}</Link>}
      </div>
      <p className="text-sm text-muted-foreground max-w-3xl">
        {t('Write what you expect to earn and spend in a year, then compare it with what really happens every month.')}
      </p>

      {isLoading ? (
        <TableSkeleton />
      ) : (
        <div className="rounded-xl border bg-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Financial year')}</TableHead>
                <TableHead>{t('For')}</TableHead>
                <TableHead className="text-end">{t('Revenue')}</TableHead>
                <TableHead className="text-end">{t('Expenses')}</TableHead>
                <TableHead className="text-end">{t('Expected profit')}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {budgets?.length ? budgets.map((b) => (
                <TableRow key={b.id}>
                  <TableCell className="font-medium">{b.year}</TableCell>
                  <TableCell><bdi>{b.branch?.name ?? t('Whole company')}</bdi></TableCell>
                  <TableCell className="text-end">{formatCents(b.revenue)}</TableCell>
                  <TableCell className="text-end">{formatCents(b.expenses)}</TableCell>
                  <TableCell className={`text-end font-medium ${b.profit < 0 ? 'text-destructive' : ''}`}>{formatCents(b.profit)}</TableCell>
                  <TableCell className="text-end whitespace-nowrap">
                    {hasPermission('view-reports') && <IconButton icon="compare_arrows" label={t('Compare')} href={`/reports/budget?budget_id=${b.id}`} />}
                    {hasPermission('edit-accounting') && <IconButton icon="edit" label={t('Edit')} href={`/budgets/${b.id}`} />}
                    {hasPermission('delete-accounting') && (
                      <IconButton icon="delete" label={t('Delete')} variant="danger" pending={remove.isPending} onClick={() => handleDelete(b)} />
                    )}
                  </TableCell>
                </TableRow>
              )) : (
                <TableEmpty colSpan={6}>{t('No budgets yet.')}</TableEmpty>
              )}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
