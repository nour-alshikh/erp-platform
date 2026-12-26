import { intlLocale } from '@/lib/i18n';

/** Short, for the axis of a chart: 12.5K */
export const chartMoney = (cents: number) =>
  new Intl.NumberFormat(intlLocale(), { notation: 'compact', maximumFractionDigits: 1 }).format(cents / 100);

export const chartTooltip = {
  contentStyle: { fontSize: 12, background: 'var(--popover)', borderColor: 'var(--border)', borderRadius: 8 },
  labelStyle: { color: 'var(--popover-foreground)' },
  itemStyle: { color: 'var(--popover-foreground)' },
  cursor: { fill: 'var(--muted)', stroke: 'var(--border)' },
};
