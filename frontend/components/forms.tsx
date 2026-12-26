'use client';

import { Children, isValidElement, useId, type OptionHTMLAttributes, type ReactNode } from 'react';
import { t } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import { SEARCH_ABOVE, SearchSelect } from '@/components/ui/search-select';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger } from '@/components/ui/select';

/** Pulls a readable message out of an axios/Laravel error response. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function apiError(e: any, fallback = t('Something went wrong')): string {
  const data = e?.response?.data;
  const firstFieldError = data?.errors ? Object.values(data.errors).flat()[0] : null;
  // Laravel's own text for an unexpected error, which it never translates.
  if (data?.message === 'Server Error') return fallback;
  return (firstFieldError as string) ?? data?.message ?? fallback;
}

/** Labelled form field with an optional hint line underneath. */
export function Field({
  label,
  hint,
  required,
  className,
  children,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      <label className="text-sm font-medium mb-1 block">
        {label}
        {required && <span className="text-destructive"> *</span>}
      </label>
      {children}
      {hint && <p className="text-xs text-muted-foreground mt-1">{hint}</p>}
    </div>
  );
}

type Choice = { value: string; label: string; disabled?: boolean };

/** What an element shows as plain text: `{code} · {name}` arrives as several children. */
const textOf = (node: ReactNode): string => Children.toArray(node).filter((part) => typeof part !== 'object').join('');

/** The choices inside `<option>` and `<optgroup>` elements. A group has a title. */
function readChoices(children: ReactNode): { title?: string; choices: Choice[] }[] {
  const groups: { title?: string; choices: Choice[] }[] = [{ choices: [] }];
  const read = (nodes: ReactNode, into: Choice[]) => Children.forEach(nodes, (node) => {
    if (!isValidElement<OptionHTMLAttributes<HTMLOptionElement>>(node)) return;
    const { value, label, disabled, children: inside } = node.props;
    if (node.type === 'option') into.push({ value: String(value ?? ''), label: textOf(inside), disabled });
    else if (node.type === 'optgroup') { const group = { title: label, choices: [] }; groups.push(group); read(inside, group.choices); }
    else read(inside, into);
  });
  read(children, groups[0].choices);
  return groups.filter((group) => group.choices.length);
}

/**
 * The dropdown. Written like a `<select>`, with `<option>`s inside; `className` places it, as with any box.
 * A long list gets a search box. When it is required, the choice with an empty value is what shows until something is chosen, and is not in the list.
 */
export function SelectField({ value, onChange, required, disabled, autoFocus, className, children, 'aria-label': label }: {
  value: string | number;
  onChange: (e: { target: { value: string } }) => void;
  required?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  className?: string;
  children: ReactNode;
  'aria-label'?: string;
}) {
  const name = useId();
  const chosen = String(value);
  const groups = readChoices(children);
  const all = groups.flatMap((group) => group.choices);
  const longest = all.reduce((text, choice) => (choice.label.length > text.length ? choice.label : text), '');

  const shown = groups.map((group) => ({ ...group, choices: group.choices.filter((choice) => choice.value || !required) }));
  const choose = (next: string | null) => { if (next !== null && next !== chosen) onChange({ target: { value: next } }); };
  const field = { name, value: chosen, required, disabled };

  const text = (
    <span className="grid min-w-0 flex-1 text-start">
      <span data-slot="select-value" className="truncate">{all.find((choice) => choice.value === chosen)?.label ?? ' '}</span>
      {/* Keeps the width of the longest choice, so that choosing does not move what is beside it. */}
      <span aria-hidden className="invisible h-0 truncate">{longest}</span>
    </span>
  );

  // The name puts the hidden input under this box, and with it the message of the browser about a missing value.
  return (
    <div className={cn('relative w-full min-w-0 [&>input]:start-1/2 [&>input]:bottom-0', className)}>
      {all.length > SEARCH_ABOVE ? (
        <SearchSelect {...field} groups={shown} onValueChange={choose} aria-label={label} autoFocus={autoFocus}
          searchText={t('Search…')} emptyText={t('Nothing matches the search.')}>{text}</SearchSelect>
      ) : (
        <Select {...field} items={all} onValueChange={choose}>
          <SelectTrigger aria-label={label} autoFocus={autoFocus}>{text}</SelectTrigger>
          <SelectContent>
            {all.some((choice) => choice.value) ? shown.map((group, i) => (
              <SelectGroup key={i}>
                {group.title && <SelectLabel>{group.title}</SelectLabel>}
                {group.choices.map((choice) => <SelectItem key={choice.value} value={choice.value} disabled={choice.disabled}>{choice.label}</SelectItem>)}
              </SelectGroup>
            )) : <p className="px-2.5 py-2 text-sm text-muted-foreground">{t('Nothing to choose from yet')}</p>}
          </SelectContent>
        </Select>
      )}
    </div>
  );
}

/** Takes one line out of a form. `label` says which, for those who cannot see it. */
export const RemoveButton = ({ label, ...props }: { label: string; onClick: () => void; disabled?: boolean; className?: string }) => (
  <IconButton icon="close" label={label} {...props}
    className={cn('text-muted-foreground hover:text-destructive', props.className)} />
);

/** The bordered panel that holds an inline create/edit form. */
export function FormPanel({
  title,
  onSubmit,
  onCancel,
  submitLabel = t('Save'),
  pending,
  children,
}: {
  title: string;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
  submitLabel?: string;
  pending?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="rounded-xl border bg-card p-6 space-y-4">
      <h2 className="font-semibold">{title}</h2>
      <form onSubmit={onSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {children}
        <div className="sm:col-span-2 flex gap-2">
          <Button type="submit" loading={pending}>
            <Icon name="save" />{pending ? t('Saving…') : submitLabel}
          </Button>
          <Button type="button" variant="ghost" onClick={onCancel}>
            <Icon name="close" />{t('Cancel')}
          </Button>
        </div>
      </form>
    </div>
  );
}

export { today } from '@/lib/utils/dates';
