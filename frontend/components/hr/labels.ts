import type { PayrollItem } from '@/lib/api/hr';
import { msg, t } from '@/lib/i18n';
import { formatNumber } from '@/lib/utils/money';

const CALCULATED: Record<string, string> = {
  base: msg('Base salary'),
  insurance: msg('Social insurance'),
  tax: msg('Payroll tax'),
  advance: msg('Advance repayment'),
};

/** What the system calculates is saved in English; what a person typed stays as it is. */
export function payrollItemLabel({ category, description, is_auto }: PayrollItem): string {
  const days = is_auto && category === 'absence' && description.match(/\d+/)?.[0];
  if (days) return t('Absence (days: {days})', { days: formatNumber(days) });
  return t((is_auto && CALCULATED[category]) || description);
}
