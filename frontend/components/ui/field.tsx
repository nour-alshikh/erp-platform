'use client';

import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { onRefused } from '@/lib/api/refused';
import { t } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { formatNumber } from '@/lib/utils/money';
import { cn } from '@/lib/utils';

type Control = HTMLInputElement | HTMLTextAreaElement;

const FieldContext = createContext<{ id: string; label: string; note?: string; wrong: boolean; accept: () => void } | null>(null);

/** What a control inside a `Field` takes from it: the id its label points at, and the message about its value. */
export function useFieldControl(id?: string) {
  const field = useContext(FieldContext);
  return {
    control: { id: id ?? field?.id, 'aria-describedby': field?.note, 'aria-invalid': field?.wrong || undefined },
    /** For controls that change without an `input` event of the browser. */
    accept: field?.accept,
    /** For a group of controls, which a `<label>` cannot name. */
    label: field?.label,
  };
}

/** Why the browser refuses a value, in the language of the app and not that of the browser. */
function reasonOf(control: Control): string {
  const { validity, type } = control;
  const limit = (value: string) => (type === 'number' ? formatNumber(Number(value)) : type === 'date' ? formatDate(value) : value);

  if (validity.badInput) return type === 'number' ? t('Enter a number.') : t('Complete this field.');
  if (validity.valueMissing) return t('This field is required.');
  if (validity.typeMismatch && type === 'email') return t('Enter a valid email address.');
  if (validity.tooShort) return t('Write at least {count} characters.', { count: formatNumber(control.minLength) });
  if (control instanceof HTMLInputElement) {
    if (validity.rangeUnderflow) return type === 'date' ? t('Choose {date} or later.', { date: limit(control.min) }) : t('It cannot be less than {min}.', { min: limit(control.min) });
    if (validity.rangeOverflow) return type === 'date' ? t('Choose {date} or earlier.', { date: limit(control.max) }) : t('It cannot be more than {max}.', { max: limit(control.max) });
    if (validity.stepMismatch) return Number(control.step || 1) % 1 ? t('Too many digits after the point.') : t('Enter a whole number.');
  }
  return control.validationMessage;
}

/**
 * One labelled control, with an optional hint. A value that is refused is explained under it: by the browser when the
 * form is sent, or by the API when `name` is the name of the value in the request.
 */
export function Field({ name, label, hint, required, className, children }: {
  name?: string;
  label: string;
  hint?: string;
  required?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const onInvalid = (e: Event) => setProblem(reasonOf(e.target as Control));
    const onSubmit = (e: Event) => { if ((e.target as HTMLElement).contains(element)) setProblem(''); };
    element.addEventListener('invalid', onInvalid, true);
    document.addEventListener('submit', onSubmit, true);
    return () => {
      element.removeEventListener('invalid', onInvalid, true);
      document.removeEventListener('submit', onSubmit, true);
    };
  }, []);

  useEffect(() => (name ? onRefused((form, errors) => {
    if (errors[name] && form.contains(box.current)) setProblem(errors[name][0]);
  }) : undefined), [name]);

  // From React and not from a listener of our own: drawing the field before React has read the typed letter would lose it.
  const onInput = (e: FormEvent) => {
    const control = e.target as Control;
    if (problem) setProblem(control.validity.valid ? '' : reasonOf(control));
  };

  const note = problem || hint ? `${id}-note` : undefined;
  const context = useMemo(() => ({ id, label, note, wrong: !!problem, accept: () => setProblem('') }), [id, label, note, problem]);

  return (
    <div ref={box} data-slot="field" className={className} onInput={onInput}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
        {required && <span className="text-destructive"> *</span>}
      </label>
      <FieldContext.Provider value={context}>{children}</FieldContext.Provider>
      {note && (
        <p id={note} key={problem} className={cn('mt-1 text-xs', problem ? 'animate-in fade-in-0 slide-in-from-top-1 text-destructive duration-150 motion-reduce:animate-none' : 'text-muted-foreground')}>
          {problem || hint}
        </p>
      )}
    </div>
  );
}
