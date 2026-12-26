'use client';

import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';

import { t } from '@/lib/i18n';
import { dateNames, today } from '@/lib/utils/dates';
import { addDays, addMonths, clamp, monthEnd, weekdayOf } from '@/lib/utils/calendar';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';

type View = 'days' | 'months' | 'years';

/** The first day of a week, counted from Sunday. The working week of Egypt starts after its Friday. */
const WEEK_START = 6;
const YEARS = 12;

interface Item { first: string; last: string; text: string; label: string; faint?: boolean }

const sixWeeks = (active: string) => {
  const first = `${active.slice(0, 8)}01`;
  const start = addDays(first, -((weekdayOf(first) - WEEK_START + 7) % 7));
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
};

const firstYear = (active: string) => Math.floor(Number(active.slice(0, 4)) / YEARS) * YEARS;

/** What a page of each view shows. */
function itemsOf(view: View, active: string, names: ReturnType<typeof dateNames>): Item[] {
  if (view === 'days') {
    return sixWeeks(active).map((day) => ({ first: day, last: day, text: String(Number(day.slice(8))), label: names.full(day), faint: day.slice(0, 7) !== active.slice(0, 7) }));
  }
  const year = active.slice(0, 4);
  if (view === 'months') {
    return Array.from({ length: 12 }, (_, i) => {
      const first = `${year}-${String(i + 1).padStart(2, '0')}-01`;
      return { first, last: monthEnd(first), text: names.month(first), label: names.monthYear(first) };
    });
  }
  return Array.from({ length: YEARS }, (_, i) => {
    const each = String(firstYear(active) + i);
    return { first: `${each}-01-01`, last: `${each}-12-31`, text: each, label: each };
  });
}

/** Steps of each view: to the next item, to the one under it, and to the next page. */
const steps: Record<View, { columns: number; next: (date: string, by: number) => string; page: (date: string, by: number) => string }> = {
  days: { columns: 7, next: addDays, page: addMonths },
  months: { columns: 3, next: addMonths, page: (date, by) => addMonths(date, by * 12) },
  years: { columns: 3, next: (date, by) => addMonths(date, by * 12), page: (date, by) => addMonths(date, by * 12 * YEARS) },
};

/**
 * Chooses a day, or a month when `month` is set. Its heading leads to the months and then to the years, for a date that
 * is far away. All dates are "2026-03-05".
 */
export function Calendar({ id, value, min, max, month = false, large, autoFocus, onPick, onClear }: {
  id?: string;
  value: string;
  min?: string;
  max?: string;
  month?: boolean;
  /** Bigger targets, for a finger. */
  large?: boolean;
  /** Takes the keyboard, as it opens or later. */
  autoFocus?: boolean;
  onPick: (date: string) => void;
  /** Without it the date cannot be emptied. */
  onClear?: () => void;
}) {
  const names = dateNames();
  const now = today();
  const [view, setView] = useState<View>(month ? 'months' : 'days');
  /** The date the keyboard is at. The page that shows is the one it is on. */
  const [active, setActive] = useState(clamp(value || now, min, max));
  const [seen, setSeen] = useState(value);
  const [way, setWay] = useState(0);
  const grid = useRef<HTMLDivElement>(null);
  const wantsFocus = useRef(false);

  // Typed in the field while the calendar is open.
  if (value !== seen) {
    setSeen(value);
    if (value) { setActive(clamp(value, min, max)); setWay(0); }
  }

  const toGrid = () => grid.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus({ preventScroll: true });
  useLayoutEffect(() => { if (autoFocus) toGrid(); }, [autoFocus]);
  useLayoutEffect(() => {
    if (wantsFocus.current) toGrid();
    wantsFocus.current = false;
  }, [active, view]);

  const { columns, next, page } = steps[view];
  const items = itemsOf(view, active, names);
  const holds = (item: Item, date: string) => item.first <= date && date <= item.last;
  const canPick = (item: Item) => (!min || item.last >= min) && (!max || item.first <= max);
  const [before, after] = view === 'days' ? [`${active.slice(0, 8)}01`, monthEnd(active)] : [items[0].first, items[items.length - 1].last];

  function show(date: string) {
    const to = clamp(date, min, max);
    setWay(Math.sign(to.localeCompare(active)));
    setActive(to);
  }

  function open(to: View) {
    wantsFocus.current = true;
    setWay(0);
    setView(to);
  }

  function pick(item: Item) {
    // The year or the month of the date, and its day as it was.
    const date = view === 'days' ? item.first : view === 'months' ? addMonths(active, Number(item.first.slice(5, 7)) - Number(active.slice(5, 7))) : addMonths(active, (Number(item.text) - Number(active.slice(0, 4))) * 12);
    if (view === 'days' || (view === 'months' && month)) { onPick(view === 'days' ? date : item.first); return; }
    setActive(clamp(date, min, max));
    open(view === 'years' ? 'months' : 'days');
  }

  function onKeyDown(e: KeyboardEvent<HTMLElement>) {
    const along = getComputedStyle(e.currentTarget).direction === 'rtl' ? -1 : 1;
    const place = (weekdayOf(active) - WEEK_START + 7) % 7;
    const moves: Record<string, () => string> = {
      ArrowRight: () => next(active, along), ArrowLeft: () => next(active, -along),
      ArrowDown: () => next(active, columns), ArrowUp: () => next(active, -columns),
      PageDown: () => page(active, 1), PageUp: () => page(active, -1),
      ...(view === 'days' && { Home: () => addDays(active, -place), End: () => addDays(active, 6 - place) }),
    };
    if (!moves[e.key]) return;
    e.preventDefault();
    const to = moves[e.key]();
    if (clamp(to, min, max) === active) return;
    wantsFocus.current = true;
    show(to);
  }

  const heading = view === 'days' ? names.monthYear(active) : view === 'months' ? active.slice(0, 4) : `${items[0].text} – ${items[items.length - 1].text}`;
  const todayItem: Item = { first: month ? `${now.slice(0, 8)}01` : now, last: month ? monthEnd(now) : now, text: '', label: '' };

  return (
    <div id={id} data-slot="calendar" className="select-none">
      <div className="mb-2 flex items-center justify-between gap-1">
        <IconButton icon="chevron_left" label={t('Previous')} disabled={!!min && before <= min} onClick={() => show(page(active, -1))} />
        {view === 'years' ? <span aria-live="polite" className="text-sm font-semibold" dir="ltr">{heading}</span> : (
          <Button type="button" variant="ghost" size="sm" aria-live="polite" onClick={() => open(view === 'days' ? 'months' : 'years')}
            aria-label={`${heading}, ${view === 'days' ? t('Choose the month') : t('Choose the year')}`}>
            {heading}<Icon name="expand_more" />
          </Button>
        )}
        <IconButton icon="chevron_right" label={t('Next')} disabled={!!max && after >= max} onClick={() => show(page(active, 1))} />
      </div>

      {view === 'days' && (
        <div aria-hidden className="grid grid-cols-7 pb-1 text-center text-xs font-medium text-muted-foreground">
          {items.slice(0, 7).map((day) => <span key={day.first}>{names.weekday(day.first)}</span>)}
        </div>
      )}
      <div className="overflow-hidden p-0.5 -m-0.5">
        <div ref={grid} key={`${view}${before}`} role="group" aria-label={heading} onKeyDown={onKeyDown}
          className={cn('grid animate-in fade-in-0 duration-150 ease-in-out motion-reduce:animate-none', view === 'days' ? 'grid-cols-7' : 'grid-cols-3 gap-1',
            way > 0 && '[--tw-enter-translate-x:12px] rtl:[--tw-enter-translate-x:-12px]', way < 0 && '[--tw-enter-translate-x:-12px] rtl:[--tw-enter-translate-x:12px]')}>
          {items.map((item) => {
            const chosen = !!value && holds(item, value);
            const current = holds(item, now);
            return (
              <button key={item.first} type="button" aria-label={item.label} aria-pressed={chosen} aria-current={current ? 'date' : undefined}
                tabIndex={holds(item, active) ? 0 : -1} disabled={!canPick(item)} onClick={() => pick(item)}
                className={cn('cursor-pointer rounded-lg text-sm tabular-nums outline-none transition-colors duration-100 hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring',
                  'disabled:cursor-not-allowed disabled:bg-transparent disabled:text-foreground/30',
                  view !== 'days' ? 'h-12' : large ? 'h-11' : 'h-9',
                  item.faint && 'text-muted-foreground',
                  current && !chosen && 'font-semibold text-tertiary inset-ring inset-ring-tertiary',
                  chosen && 'bg-tertiary font-semibold text-tertiary-foreground hover:bg-tertiary hover:text-tertiary-foreground')}>
                {item.text}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-2 flex justify-between gap-2 border-t pt-2">
        <Button type="button" variant="ghost" size="sm" disabled={!canPick(todayItem)} onClick={() => onPick(todayItem.first)}><Icon name="event" />{month ? t('This month') : t('Today')}</Button>
        {onClear && <Button type="button" variant="ghost" size="sm" disabled={!value} onClick={onClear}><Icon name="backspace" />{t('Clear')}</Button>}
      </div>
    </div>
  );
}
