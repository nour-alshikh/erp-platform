'use client';

import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, useState, type ChangeEvent, type ComponentPropsWithoutRef, type KeyboardEvent } from 'react';

import { t } from '@/lib/i18n';
import { formatNumber } from '@/lib/utils/money';
import { decimalsOf, grouped, readTyped, stepped, valueOfTyped } from '@/lib/utils/typed-number';
import { cn } from '@/lib/utils';
import { useFieldControl } from '@/components/ui/field';
import { fieldStyles } from '@/components/ui/field-styles';

/** Keeps the sign before the digits in a line that runs from the right. */
const shownAs = (text: string) => (text.startsWith('-') ? `\u200e${text}` : text);

const COMMAS = /[,\u066c]/g;
/** What the cursor passes on its way. The commas and the mark before a sign come and go. */
const COUNTED = /[^,\u066c\u200e]/g;
const countedAfter = (text: string, at: number) => text.slice(at).match(COUNTED)?.length ?? 0;

/** The place in a text with so many characters after it, before a comma rather than after it. */
function placeBefore(text: string, count: number): number {
  let at = text.length;
  while (at > 0 && (countedAfter(text, at) < count || text[at - 1] === ',')) at--;
  return at;
}

const limitText = (limit: number) => (decimalsOf(limit) > 2 ? String(limit) : formatNumber(limit));

/**
 * What `<Input type="number">` draws, in place of the number field of the browser: that one shows ١٤ for 14 in an Arabic
 * browser. It takes the same `min`, `max` and `step`, and gives the same text in `e.target.value`, whichever digits are typed.
 * The arrows up and down change it by one. An amount of money is `money`: 1,234,567.50, with its commas while it is typed.
 */
export const NumberInput = forwardRef<HTMLInputElement, Omit<ComponentPropsWithoutRef<'input'>, 'type' | 'defaultValue'> & { money?: boolean }>(function NumberInput({
  id, value, onChange, onBlur, onKeyDown, min, max, step = 1, money = false, className, onFocus, onMouseDown, onPaste, ...props
}, ref) {
  const { control } = useFieldControl(id);
  const input = useRef<HTMLInputElement>(null);
  /** Where the cursor goes after drawing: how many characters are after it. */
  const cursor = useRef<number | 'all' | null>(null);
  /** The mouse is on its way to put the cursor somewhere. */
  const pressed = useRef(false);
  /** What is being typed, such as "1." on the way to "1.5". Null shows the value. */
  const [draft, setDraft] = useState<string | null>(null);
  const [active, setActive] = useState(false);
  useImperativeHandle(ref, () => input.current!, []);

  const least = min === undefined || min === '' ? -Infinity : Number(min);
  const most = max === undefined || max === '' ? Infinity : Number(max);
  const by = Number(step);
  const negative = least < 0;
  const whole = by % 1 === 0;

  const given = value === undefined || value === null ? '' : String(value);
  const isGiven = (typed: string) => {
    const next = valueOfTyped(typed);
    return next === given || (next !== '' && given !== '' && Number(next) === Number(given));
  };
  const text = draft !== null && isGiven(draft) ? draft : given;
  const shown = shownAs(money ? grouped(text, !active) : text);

  /** Why a text is refused. A missing number is left to `required`. */
  function problemOf(typed: string): string {
    if (!typed) return '';
    const next = valueOfTyped(typed);
    if (!next) return t('Enter a number.');
    if (Number(next) < least) return t('It cannot be less than {min}.', { min: limitText(least) });
    if (Number(next) > most) return t('It cannot be more than {max}.', { max: limitText(most) });
    if (decimalsOf(next) > decimalsOf(step)) return whole ? t('Enter a whole number.') : t('Too many digits after the point.');
    return '';
  }

  const problem = problemOf(text);
  useLayoutEffect(() => { input.current?.setCustomValidity(problem); }, [problem]);

  useLayoutEffect(() => {
    const element = input.current;
    if (cursor.current === null || !element) return;
    const after = cursor.current;
    cursor.current = null;
    if (document.activeElement !== element) return;
    if (after === 'all') return element.select();
    const at = placeBefore(element.value, after);
    element.setSelectionRange(at, at);
  });

  function handleChange(e: ChangeEvent<HTMLInputElement>) {
    const element = e.target;
    const after = countedAfter(element.value, element.selectionEnd ?? element.value.length);
    const { data } = e.nativeEvent as InputEvent;
    // Its own commas move while it is typed. Those that come with a whole amount must be where they belong.
    const typed = data && isMisplaced(data) ? null : readTyped(money ? element.value.replace(COMMAS, '') : element.value, { negative, whole });

    if (typed === null || typed === text) {
      // Nothing was added to the number: as if the key was never pressed.
      element.value = shown;
      const at = placeBefore(shown, after);
      element.setSelectionRange(at, at);
      return;
    }
    cursor.current = after;
    setDraft(typed);
    // Now and not after drawing: the `Field` around it asks about it right after this.
    element.setCustomValidity(problemOf(typed));
    element.value = valueOfTyped(typed);
    onChange?.(e);
  }

  /** Such as "1,5": it could be read as 15. */
  const isMisplaced = (part: string) => part.length > 1 && /[,\u066c]/.test(part) && readTyped(part, { negative: true, whole: false }) === null;

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    onKeyDown?.(e);
    stepOverComma(e);
    const sign = { ArrowUp: 1, ArrowDown: -1 }[e.key];
    if (!sign || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || props.readOnly) return;
    e.preventDefault();
    const element = e.currentTarget;
    const next = stepped(valueOfTyped(text), sign * Math.max(1, by), least, most);
    // As if it was typed, so that React hears of it.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(element, next);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  }

  /** Deleting beside a comma deletes the digit behind it. */
  function stepOverComma({ key, currentTarget: element }: KeyboardEvent<HTMLInputElement>) {
    const at = element.selectionStart ?? 0;
    if (at !== element.selectionEnd) return;
    if (key === 'Backspace' && element.value[at - 1] === ',') element.setSelectionRange(at - 1, at - 1);
    if (key === 'Delete' && element.value[at] === ',') element.setSelectionRange(at + 1, at + 1);
  }

  return (
    <input
      ref={input} type="text" autoComplete="off" role="spinbutton"
      // The number pad of an iPhone has no minus.
      inputMode={negative ? undefined : whole ? 'numeric' : 'decimal'}
      aria-valuenow={valueOfTyped(text) ? Number(valueOfTyped(text)) : undefined}
      aria-valuemin={Number.isFinite(least) ? least : undefined} aria-valuemax={Number.isFinite(most) ? most : undefined}
      {...control} data-slot="input" {...props} value={shown}
      onChange={handleChange} onKeyDown={handleKeyDown}
      onMouseDown={(e) => { pressed.current = true; onMouseDown?.(e); }}
      onFocus={(e) => {
        // Reached with Tab, all of it is selected, and drawing it without its ".00" would undo that.
        if (!pressed.current) cursor.current = 'all';
        setActive(true);
        onFocus?.(e);
      }}
      onBlur={(e) => { pressed.current = false; setActive(false); setDraft(null); onBlur?.(e); }}
      onPaste={(e) => { onPaste?.(e); if (isMisplaced(e.clipboardData.getData('text').trim())) e.preventDefault(); }}
      className={cn(fieldStyles, 'h-10 px-3 py-1', className)}
    />
  );
});
