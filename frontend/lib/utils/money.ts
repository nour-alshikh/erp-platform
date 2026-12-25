import { intlLocale } from '@/lib/i18n';

/** Making a formatter is slow, and a long list needs hundreds of numbers. */
const formatters: Record<string, Intl.NumberFormat> = {};

function formatter(digits?: number): Intl.NumberFormat {
  const locale = intlLocale();
  return (formatters[`${locale}:${digits}`] ??= new Intl.NumberFormat(
    locale, digits === undefined ? { maximumFractionDigits: 2 } : { minimumFractionDigits: digits, maximumFractionDigits: digits },
  ));
}

/** Format integer cents to a display string: 123456 → "1,234.56", or "١٬٢٣٤٫٥٦" in Arabic. */
export function formatCents(cents: number, currency?: string | null): string {
  const formatted = formatter(2).format(cents / 100);
  return currency ? `${currency} ${formatted}` : formatted;
}

/** "1 USD = 48.5 EGP" */
export function formatRate(code: string, rate: number, company: string | undefined): string {
  const value = new Intl.NumberFormat(intlLocale(), { maximumFractionDigits: 6 }).format(rate);
  return `${formatNumber(1)} ${code} = ${value} ${company ?? ''}`;
}

/** Quantities, counts and percentages. */
export const formatNumber = (value: number | string) => formatter().format(Number(value));

/** Convert a user-typed value (e.g. "99.99") to integer cents: → 9999 */
export function toCents(value: string | number): number {
  return Math.round(parseFloat(String(value)) * 100);
}
