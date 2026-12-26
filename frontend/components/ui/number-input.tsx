'use client';

import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, useState, type ChangeEvent, type ComponentPropsWithoutRef, type KeyboardEvent } from 'react';

import { t } from '@/lib/i18n';
import { formatNumber } from '@/lib/utils/money';
import { decimalsOf, readTyped, stepped, valueOfTyped } from '@/lib/utils/typed-number';
import { cn } from '@/lib/utils';
import { useFieldControl } from '@/components/ui/field';
import { fieldStyles } from '@/components/ui/field-styles';

/** Keeps the sign before the digits in a line that runs from the right. */
const shownAs = (text: string) => (text.startsWith('-') ? `\u200e${text}` : text);

const limitText = (limit: number) => (decimalsOf(limit) > 2 ? String(limit) : formatNumber(limit));

/**
 * What `<Input type="number">` draws, in place of the number field of the browser: that one shows ١٤ for 14 in an Arabic
 * browser. It takes the same `min`, `max` and `step`, and gives the same text in `e.target.value`, whichever digits are typed.
 * The arrows up and down change it by one.
 */
export const NumberInput = forwardRef<HTMLInputElement, Omit<ComponentPropsWithoutRef<'input'>, 'type' | 'defaultValue'>>(function NumberInput({
  id, value, onChange, onBlur, onKeyDown, min, max, step = 1, className, ...props
}, ref) {
  const { control } = useFieldControl(id);
  const input = useRef<HTMLInputElement>(null);
  /** Where the cursor goes after drawing, counted from the end. */
  const cursor = useRef<number | null>(null);
  /** What is being typed, such as "1." on the way to "1.5". Null shows the value. */
  const [draft, setDraft] = useState<string | null>(null);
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
    const at = Math.max(0, element.value.length - cursor.current);
    cursor.current = null;
    if (document.activeElement === element) element.setSelectionRange(at, at);
  });

  function handleChange(e: ChangeEvent<HTMLInputElement>) {
    const element = e.target;
    const fromEnd = element.value.length - (element.selectionEnd ?? element.value.length);
    const typed = readTyped(element.value, { negative, whole });
    const next = typed ?? text;
    cursor.current = Math.min(fromEnd, next.length);
    setDraft(next);

    if (typed === null || typed === text) {
      // Nothing was added to the number: as if the key was never pressed.
      element.value = shownAs(text);
      const at = Math.max(0, element.value.length - fromEnd);
      element.setSelectionRange(at, at);
      cursor.current = null;
      return;
    }
    // Now and not after drawing: the `Field` around it asks about it right after this.
    element.setCustomValidity(problemOf(typed));
    element.value = valueOfTyped(typed);
    onChange?.(e);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    onKeyDown?.(e);
    const sign = { ArrowUp: 1, ArrowDown: -1 }[e.key];
    if (!sign || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || props.readOnly) return;
    e.preventDefault();
    const element = e.currentTarget;
    const next = stepped(valueOfTyped(text), sign * Math.max(1, by), least, most);
    // As if it was typed, so that React hears of it.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(element, next);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  }

  return (
    <input
      ref={input} type="text" autoComplete="off" role="spinbutton"
      // The number pad of an iPhone has no minus.
      inputMode={negative ? undefined : whole ? 'numeric' : 'decimal'}
      aria-valuenow={valueOfTyped(text) ? Number(valueOfTyped(text)) : undefined}
      aria-valuemin={Number.isFinite(least) ? least : undefined} aria-valuemax={Number.isFinite(most) ? most : undefined}
      {...control} data-slot="input" {...props} value={shownAs(text)}
      onChange={handleChange} onKeyDown={handleKeyDown} onBlur={(e) => { setDraft(null); onBlur?.(e); }}
      className={cn(fieldStyles, 'h-10 px-3 py-1', className)}
    />
  );
});
