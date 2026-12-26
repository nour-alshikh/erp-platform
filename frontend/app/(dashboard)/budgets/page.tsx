'use client';

import Link from 'next/link';
import { confirm } from '@/components/ui/confirm';
import { toast } from 'sonner';
import type { Budget } from '@/lib/api/budgets';
import { useBudgets, useDeleteBudget } from '@/lib/hooks/useBudgets';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { t } from '@/lib/i18n';
import { formatCents } from '@/lib/utils/money';
import { apiError } from '@/components/forms';
import { buttonVariants } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { LocalTable } from '@/components/DataTable';

export default function BudgetsPage() {
  const { data: budgets, isError } = useBudgets();
  const { hasPermission } = usePermissions();
  const remove = useDeleteBudget();

  async function handleDelete(budget: Budget) {
    if (!(await confirm({ title: t('Delete the budget of {year}?', { year: budget.year }), text: t('This cannot be undone.'), action: t('Delete'), icon: 'delete', danger: true }))) return;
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

      <LocalTable
        rows={budgets} failed={isError} placeholder={t('Year or branch')} empty={t('No budgets yet.')}
        columns={[
          { label: t('Financial year'), value: (b) => String(b.year), cell: (b) => <span className="font-medium">{b.year}</span> },
          { label: t('For'), value: (b) => b.branch?.name ?? t('Whole company'), card: 'subtitle', cell: (b) => <bdi>{b.branch?.name ?? t('Whole company')}</bdi> },
          { label: t('Revenue'), value: (b) => b.revenue, end: true, cell: (b) => formatCents(b.revenue) },
          { label: t('Expenses'), value: (b) => b.expenses, end: true, cell: (b) => formatCents(b.expenses) },
          { label: t('Expected profit'), value: (b) => b.profit, end: true, cell: (b) => <span className={`font-medium ${b.profit < 0 ? 'text-destructive' : ''}`}>{formatCents(b.profit)}</span> },
        ]}
        actions={(b) => [
          hasPermission('view-reports') && { icon: 'compare_arrows', label: t('Compare'), href: `/reports/budget?budget_id=${b.id}` },
          hasPermission('edit-accounting') && { icon: 'edit', label: t('Edit'), href: `/budgets/${b.id}` },
          hasPermission('delete-accounting') && { icon: 'delete', label: t('Delete'), danger: true, pending: remove.isPending, onSelect: () => handleDelete(b) },
        ]}
      />
    </div>
  );
}
