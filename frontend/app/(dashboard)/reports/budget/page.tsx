import { BudgetReportView } from '@/components/budgets/BudgetReportView';

/** A server page, so ?budget_id= is known on a direct visit too. */
export default function BudgetReportPage({ searchParams }: { searchParams: { budget_id?: string } }) {
  const id = Number(searchParams.budget_id) || undefined;
  return <BudgetReportView key={id} initialId={id} />;
}
