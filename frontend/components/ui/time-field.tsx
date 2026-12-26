'use client';

import { forwardRef, useLayoutEffect, useRef, type KeyboardEvent } from 'react';

import { t } from '@/lib/i18n';
import { formatTime } from '@/lib/utils/dates';
import { readTime } from '@/lib/utils/calendar';
import { cn } from '@/lib/utils';
import { Icon } from '@/components/ui/icon';
import { itemStyles } from '@/components/ui/select';
import { WrittenField, type PanelProps, type WrittenProps } from '@/components/ui/written-field';

/** Every half hour of a day. Others are written. */
const times = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);

/** Where the list starts when nothing is chosen: the hour most people start working. */
const USUAL = '08:00';

/** A time: written, or chosen from a list. It takes and gives "14:30", as `<input type="time">` does. 830 and 2 pm can be read too. */
export const TimeField = forwardRef<HTMLInputElement, WrittenProps>(function TimeField(props, ref) {
  return (
    <WrittenField
      ref={ref} {...props} write={(time) => time.slice(0, 5)} read={readTime} isWhole={(text) => /^\d\d:\d\d$/.test(text)}
      problemOf={(text) => (readTime(text) ? '' : t('Write the time like {time}.', { time: '14:30' }))}
      icon="schedule" openText={t('Open the list of times')} heading={t('Choose a time')} placeholder={t('hh:mm')} popupClassName="overflow-hidden"
    >
      {(panel) => <TimeList {...panel} value={props.value.slice(0, 5)} />}
    </WrittenField>
  );
});

function TimeList({ id, value, large, autoFocus, onPick }: PanelProps & { value: string }) {
  const list = useRef<HTMLDivElement>(null);
  // The one that is chosen, or the last one before it.
  const start = times.filter((time) => time <= (value || USUAL)).length - 1;

  useLayoutEffect(() => {
    const item = list.current?.children[start] as HTMLElement | undefined;
    if (list.current && item) list.current.scrollTop = item.offsetTop - list.current.clientHeight / 2 + item.clientHeight / 2;
  }, [start]);
  useLayoutEffect(() => {
    if (autoFocus) (list.current?.querySelector('[tabindex="0"]') as HTMLElement | null)?.focus({ preventScroll: true });
  }, [autoFocus]);

  function onKeyDown(e: KeyboardEvent<HTMLElement>) {
    const items = Array.from(e.currentTarget.children) as HTMLElement[];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, PageDown: at + 6, PageUp: at - 6, Home: 0, End: items.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    items[Math.min(Math.max(to, 0), items.length - 1)].focus();
  }

  return (
    <div ref={list} id={id} role="group" aria-label={t('Choose a time')} data-slot="time-list" onKeyDown={onKeyDown}
      className={cn('relative overflow-y-auto overscroll-contain', large ? 'max-h-80' : 'max-h-64')}>
      {times.map((time, i) => {
        const spoken = formatTime(time);
        return (
          <button key={time} type="button" tabIndex={i === start ? 0 : -1} aria-pressed={time === value} data-selected={time === value ? '' : undefined} onClick={() => onPick(time)}
            className={cn(itemStyles, 'w-full tabular-nums hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground data-selected:hover:bg-tertiary-container', large && 'min-h-11')}>
            <span>{time}</span>
            {spoken !== time && <span className="text-xs text-muted-foreground">{spoken}</span>}
            {time === value && <Icon name="check" className="ms-auto size-4.5" />}
          </button>
        );
      })}
    </div>
  );
}
