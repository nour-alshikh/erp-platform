'use client';

import { forwardRef } from 'react';

import { t } from '@/lib/i18n';
import { formatDate, monthName, today } from '@/lib/utils/dates';
import { isWhole, monthEnd, readDate, writeDate } from '@/lib/utils/calendar';
import { Calendar } from '@/components/ui/calendar';
import { WrittenField, type WrittenProps } from '@/components/ui/written-field';

/**
 * A date: written, or chosen from a calendar. It takes and gives the same values as `<input type="date">`:
 * "2026-03-05", or "2026-03" with `month`, and empty for none. 5/3 is enough to write a day of this year.
 */
export const DateField = forwardRef<HTMLInputElement, WrittenProps & {
  min?: string;
  max?: string;
  /** Asks for a month and not for a day. */
  month?: boolean;
}>(function DateField({ min, max, month = false, ...props }, ref) {
  const { value, required } = props;
  const size = month ? 7 : 10;
  const [from, to] = [min && (month ? `${min.slice(0, 7)}-01` : min), max && (month ? monthEnd(`${max.slice(0, 7)}-01`) : max)];
  const say = (date: string) => (month ? monthName({ month: Number(date.slice(5, 7)), year: Number(date.slice(0, 4)) }) : formatDate(date));

  function problemOf(text: string): string {
    const date = readDate(text, today(), month);
    if (!date) return month ? t('Write the month like {month}.', { month: writeDate(today().slice(0, 7)) }) : t('Write the date like {date}.', { date: writeDate(today()) });
    if (from && date < from) return t('Choose {date} or later.', { date: say(from) });
    if (to && date > to) return t('Choose {date} or earlier.', { date: say(to) });
    return '';
  }

  return (
    <WrittenField
      ref={ref} {...props} write={(date) => writeDate(date.slice(0, size))} read={(text) => readDate(text, today(), month)?.slice(0, size) ?? null}
      isWhole={isWhole} problemOf={problemOf} icon={month ? 'date_range' : 'event'} openText={t('Open the calendar')}
      heading={month ? t('Choose a month') : t('Choose a date')} placeholder={month ? t('mm/yyyy') : t('dd/mm/yyyy')}
      popupClassName="max-h-none w-76 max-w-none min-w-0 p-3"
    >
      {({ onPick, ...panel }) => (
        <Calendar {...panel} month={month} min={from} max={to} value={value && (month ? `${value}-01` : value.slice(0, 10))}
          onPick={(date) => onPick(date.slice(0, size))} onClear={required ? undefined : () => onPick('')} />
      )}
    </WrittenField>
  );
});
