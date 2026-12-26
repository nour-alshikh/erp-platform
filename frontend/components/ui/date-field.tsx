'use client';

import { forwardRef, useId, useImperativeHandle, useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react';
import { Popover } from '@base-ui/react/popover';

import { t } from '@/lib/i18n';
import { useIsPhone } from '@/lib/hooks/usePreference';
import { formatDate, monthName, today } from '@/lib/utils/dates';
import { isWhole, monthEnd, readDate, writeDate } from '@/lib/utils/calendar';
import { cn } from '@/lib/utils';
import { Calendar } from '@/components/ui/calendar';
import { useFieldControl } from '@/components/ui/field';
import { fieldStyles } from '@/components/ui/field-styles';
import { Icon } from '@/components/ui/icon';
import { GAP, popupStyles, usePress } from '@/components/ui/select';
import { Sheet } from '@/components/ui/sheet';

interface Props {
  /** "2026-03-05", or "2026-03" with `month`. Empty for none. */
  value: string;
  onChange: (e: { target: { value: string } }) => void;
  min?: string;
  max?: string;
  /** Asks for a month and not for a day. */
  month?: boolean;
  required?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  id?: string;
  name?: string;
  title?: string;
  className?: string;
  onBlur?: () => void;
  'aria-label'?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
}

/**
 * A date: written, or chosen from a calendar that opens under it, and in a sheet on a phone. It takes and gives the same
 * values as `<input type="date">`. 5/3 is enough to write a day of this year; the arrow down goes into the calendar.
 */
export const DateField = forwardRef<HTMLInputElement, Props>(function DateField({
  value, onChange, min, max, month = false, required, disabled, className, onBlur, id, ...props
}, ref) {
  const { control, accept, label } = useFieldControl(id);
  const { origin, pressProps } = usePress();
  const phone = useIsPhone();
  const calendarId = useId();
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  /** With the keyboard in the calendar, or still in the field. */
  const [open, setOpen] = useState<'field' | 'calendar' | null>(null);
  /** What is being written. Null shows the value. */
  const [draft, setDraft] = useState<string | null>(null);
  const [told, setTold] = useState(value);

  useImperativeHandle(ref, () => input.current!, []);

  // Changed from outside, and not by what is written here.
  if (value !== told) {
    setTold(value);
    setDraft(null);
  }

  const size = month ? 7 : 10;
  const text = draft ?? writeDate(value.slice(0, size));
  const [from, to] = [min && (month ? `${min.slice(0, 7)}-01` : min), max && (month ? monthEnd(`${max.slice(0, 7)}-01`) : max)];
  const say = (date: string) => (month ? monthName({ month: Number(date.slice(5, 7)), year: Number(date.slice(0, 4)) }) : formatDate(date));

  /** Why a text is refused, or an empty text. A missing one is left to `required`. */
  function problemOf(written: string): string {
    if (!written.trim()) return '';
    const date = readDate(written, today(), month);
    if (!date) return month ? t('Write the month like {month}.', { month: writeDate(today().slice(0, 7)) }) : t('Write the date like {date}.', { date: writeDate(today()) });
    if (from && date < from) return t('Choose {date} or later.', { date: say(from) });
    if (to && date > to) return t('Choose {date} or earlier.', { date: say(to) });
    return '';
  }

  const problem = problemOf(text);
  useLayoutEffect(() => { input.current?.setCustomValidity(problem); }, [problem]);

  function tell(next: string) {
    if (next === value) return;
    setTold(next);
    onChange({ target: { value: next } });
  }

  function write(element: HTMLInputElement) {
    const written = element.value;
    // Now and not after drawing: the `Field` around it asks about it right after this.
    element.setCustomValidity(problemOf(written));
    setDraft(written);
    const date = isWhole(written) ? readDate(written, today(), month) : null;
    if (date) tell(date.slice(0, size));
    else if (!written.trim()) tell('');
  }

  /** Done writing: what can be read becomes the value, and the rest stays to be corrected. */
  function finish() {
    if (draft === null) return;
    const date = readDate(draft, today(), month);
    if (date || !draft.trim()) setDraft(null);
    tell(date?.slice(0, size) ?? '');
  }

  function choose(date: string) {
    input.current?.setCustomValidity('');
    setDraft(null);
    setOpen(null);
    accept?.();
    tell(date.slice(0, size));
    input.current?.focus();
  }

  /** Closes the calendar and nothing else: a dialog around the field listens for the same key. */
  function onEscape(e: KeyboardEvent) {
    if (e.key !== 'Escape' || !open) return;
    e.stopPropagation();
    setOpen(null);
    input.current?.focus();
  }

  function onKeyDown(e: KeyboardEvent) {
    onEscape(e);
    if (e.key === 'ArrowDown') { e.preventDefault(); finish(); setOpen('calendar'); }
    if (e.key === 'Enter') { finish(); setOpen(null); }
    if (e.key === 'Tab') setOpen(null);
  }

  function leave(e: FocusEvent) {
    if (box.current?.contains(e.relatedTarget)) return;
    finish();
    onBlur?.();
  }

  const heading = props['aria-label'] ?? label ?? (month ? t('Choose a month') : t('Choose a date'));
  const calendar = (
    <Calendar id={calendarId} month={month} min={from} max={to} large={phone} autoFocus={open === 'calendar' || phone}
      value={value && (month ? `${value}-01` : value.slice(0, 10))} onPick={choose} onClear={required ? undefined : () => choose('')} />
  );

  return (
    <>
      <div ref={box} data-slot="date-field" className={cn('relative w-full min-w-0', className)} {...pressProps} onBlur={leave}>
        <input
          ref={input} type="text" autoComplete="off" dir="ltr" role="combobox" aria-haspopup="dialog" aria-expanded={!!open} aria-controls={open ? calendarId : undefined}
          {...control} {...props} required={required} disabled={disabled} value={text}
          // A phone opens the calendar in place of its keyboard.
          inputMode={phone ? 'none' : 'numeric'} placeholder={month ? t('mm/yyyy') : t('dd/mm/yyyy')}
          onChange={(e) => write(e.target)} onKeyDown={onKeyDown} onClick={() => setOpen((now) => now ?? 'field')}
          className={cn(fieldStyles, 'h-10 py-1 ps-3 pe-9 tabular-nums rtl:ps-9 rtl:pe-3 rtl:text-right')}
        />
        <button type="button" tabIndex={-1} disabled={disabled} aria-label={t('Open the calendar')} onClick={() => setOpen(open ? null : 'calendar')}
          className="absolute inset-y-0 end-0 grid w-9 cursor-pointer place-items-center rounded-e-lg text-muted-foreground outline-none transition-colors hover:text-foreground disabled:cursor-not-allowed disabled:text-foreground/30 [&>svg]:size-5">
          <Icon name={month ? 'date_range' : 'event'} />
        </button>
      </div>

      {phone ? <Sheet open={!!open} onOpenChange={(next) => { if (!next) setOpen(null); }} title={heading}>{calendar}</Sheet> : (
        <Popover.Root open={!!open} onOpenChange={(next, { reason, event }) => {
          // A press on the field itself is for the field.
          if (!next && !(reason === 'outside-press' && box.current?.contains(event.target as Node))) setOpen(null);
        }}>
          <Popover.Portal>
            <Popover.Positioner anchor={box} sideOffset={GAP} align="start" className="z-50 print:hidden">
              <Popover.Popup data-slot="date-popup" aria-label={heading} style={origin} initialFocus={false} finalFocus={false} onKeyDown={onEscape}
                className={cn(popupStyles, 'max-h-none w-76 max-w-none min-w-0 p-3')}>
                {calendar}
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      )}
    </>
  );
});
