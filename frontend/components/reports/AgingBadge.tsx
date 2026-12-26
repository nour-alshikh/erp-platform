import { t } from '@/lib/i18n';
import { formatNumber } from '@/lib/utils/money';
import { Badge } from '@/components/ui/badge';

/** Days past the due date, in the colours of the totals above the table: up to 60 days a warning, then red. */
export function AgingBadge({ days }: { days: number }) {
  if (days <= 0) return <Badge variant="success">{t('Current')}</Badge>;
  return <Badge variant={days <= 60 ? 'warning' : 'destructive'}>{t('{days}d', { days: formatNumber(days) })}</Badge>;
}
