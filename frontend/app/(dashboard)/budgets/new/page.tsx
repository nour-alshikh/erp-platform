'use client';

import { useAccounts } from '@/lib/hooks/useAccounting';
import { useCompany } from '@/lib/hooks/useSettings';
import type { Account } from '@/lib/types/accounting';
import { t } from '@/lib/i18n';
import { BudgetForm } from '@/components/budgets/BudgetForm';
import { TableSkeleton } from '@/components/ui/TableSkeleton';

export default function NewBudgetPage() {
  const { data: accounts } = useAccounts() as { data?: Account[] };
  const { data: company } = useCompany();

  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="text-2xl font-bold">{t('New Budget')}</h1>
      {accounts && company
        ? <BudgetForm accounts={accounts} thisYear={company.fiscal_year_start} />
        : <TableSkeleton />}
    </div>
  );
}
