import { getLocale, intlLocale } from '@/lib/i18n';

const formatters: Record<string, Intl.DateTimeFormat> = {};
/** Always shown alone: in a list to choose from, or on the axis of a chart, which cuts isolated text. */
const alone = ['month', 'day', 'short', 'weekday'];

function format(date: Date, name: string, options: Intl.DateTimeFormatOptions): string {
  const locale = intlLocale();
  const text = (formatters[`${locale}:${name}`] ??= new Intl.DateTimeFormat(locale, options)).format(date);
  // Isolated, or the day of "CIB · 5 مارس" joins the Latin word before it and leaves its month.
  return getLocale() === 'ar' && !alone.includes(name) ? `\u2067${text}\u2069` : text;
}

/** The user's own day, "2026-03-05". An ISO time would still say yesterday for the first hours after midnight. */
export function today(): string {
  const now = new Date();
  const two = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** "2026-03-05" → "5 Mar 2026", or "5 مارس 2026" in Arabic. */
export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  return format(new Date(year, month - 1, day), 'date', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Takes "2026-03-05 14:30:00", shown as it is, or an ISO time with its zone, shown in the user's own zone. */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  return format(new Date(value.replace(' ', 'T')), 'datetime', { dateStyle: 'medium', timeStyle: 'short' });
}

/** "14:30" out of a full time, or as it is. */
export function formatTime(value: string | null | undefined): string {
  if (!value) return '—';
  const [hours, minutes] = value.slice(value.length > 8 ? 11 : 0).split(':').map(Number);
  return format(new Date(2000, 0, 1, hours, minutes), 'time', { timeStyle: 'short' });
}

/** The twelve months in the user's language, January first. */
export const monthNames = () => Array.from({ length: 12 }, (_, i) => format(new Date(2000, i, 1), 'month', { month: 'long' }));

/** "March 2026" */
export const monthName = ({ month, year }: { month: number; year: number }) =>
  format(new Date(year, month - 1, 1), 'period', { month: 'long', year: 'numeric' });

/** "2026-03-05" → "5 Mar", for the axis of a chart. */
export function formatDay(value: string): string {
  const [year, month, day] = value.split('-').map(Number);
  return format(new Date(year, month - 1, day), 'day', { day: 'numeric', month: 'short' });
}

/** "2026-03" → "Mar 26", for the axis of a chart. */
export function formatMonth(value: string): string {
  const [year, month] = value.split('-').map(Number);
  return format(new Date(year, month - 1, 1), 'short', { month: 'short', year: '2-digit' });
}

const day = (value: string) => { const [year, month, date] = value.split('-').map(Number); return new Date(year, month - 1, date); };

/** The names a calendar needs, of a day given as "2026-03-05". */
export const dateNames = () => ({
  full: (value: string) => format(day(value), 'full', { dateStyle: 'full' }),
  weekday: (value: string) => format(day(value), 'weekday', { weekday: 'narrow' }),
  month: (value: string) => format(day(value), 'month', { month: 'long' }),
  monthYear: (value: string) => format(day(value), 'period', { month: 'long', year: 'numeric' }),
});
