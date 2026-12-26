'use client';

import { useParams } from 'next/navigation';
import { useAccounts } from '@/lib/hooks/useAccounting';
import { useBudget } from '@/lib/hooks/useBudgets';
import type { Account } from '@/lib/types/accounting';
import { t } from '@/lib/i18n';
import { BudgetForm, BudgetFormSkeleton } from '@/components/budgets/BudgetForm';
import { PageSkeleton } from '@/components/ui/skeletons';

export default function EditBudgetPage() {
  const { id } = useParams<{ id: string }>();
  const { data: budget, isLoading } = useBudget(Number(id));
  const { data: accounts } = useAccounts() as { data?: Account[] };

  if (isLoading || !accounts) return (
    <PageSkeleton className="max-w-4xl"><BudgetFormSkeleton /></PageSkeleton>
  );
  if (!budget) return <p className="text-destructive">{t('Budget not found.')}</p>;

  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="text-2xl font-bold">{t('Budget of {year}', { year: budget.year })} · <bdi>{budget.branch?.name ?? t('Whole company')}</bdi></h1>
      <BudgetForm budget={budget} accounts={accounts} thisYear={budget.year_start} />
    </div>
  );
}
