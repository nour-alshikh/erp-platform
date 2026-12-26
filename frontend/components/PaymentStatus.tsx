import { today } from '@/lib/utils/dates';
import { StatusBadge } from '@/components/ui/status-badge';

/** How far an invoice or a bill is paid, and whether its due date has passed: the same rule as the "Overdue" filter of the API. */
export function PaymentStatus({ status, dueDate }: { status: string; dueDate: string | null | undefined }) {
  const overdue = ['unpaid', 'partial'].includes(status) && !!dueDate && dueDate.slice(0, 10) < today();

  return (
    <>
      <StatusBadge status={status} />
      {overdue && <StatusBadge status="overdue" />}
    </>
  );
}
