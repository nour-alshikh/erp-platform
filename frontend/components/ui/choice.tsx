'use client';

import { useId, type ReactNode } from 'react';

import { cn } from '@/lib/utils';
import { useFieldControl } from './field';
import { Icon, type IconName } from './icon';

/**
 * One of two or three short choices, all in sight: the segmented button of Material 3, for where a dropdown would hide
 * them. Inside a `Field` it takes its name from there, elsewhere give it a `label`.
 */
export function Choice<T extends string>({ value, onChange, options, label, disabled, className }: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: ReactNode; icon?: IconName }[];
  label?: string;
  disabled?: boolean;
  className?: string;
}) {
  const name = useId();
  const { control, label: fieldLabel } = useFieldControl();
  const at = options.findIndex((option) => option.value === value);

  return (
    <div
      role="radiogroup" data-slot="choice" aria-label={label ?? fieldLabel} aria-describedby={control['aria-describedby']}
      className={cn('relative grid h-10 auto-cols-fr grid-flow-col rounded-lg border border-input bg-card p-1 dark:bg-input/25', className)}
    >
      {at >= 0 && (
        <span
          aria-hidden style={{ width: `calc((100% - 0.5rem) / ${options.length})`, ['--at' as string]: at }}
          className={cn('pointer-events-none absolute inset-y-1 start-1 rounded-md bg-tertiary-container transition-transform duration-200 ease-in-out motion-reduce:transition-none',
            'ltr:translate-x-[calc(var(--at)*100%)] rtl:translate-x-[calc(var(--at)*-100%)]', disabled && 'bg-foreground/10')}
        />
      )}
      {options.map((option) => (
        <label
          key={option.value}
          className={cn(
            'relative flex min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors duration-200 ease-in-out select-none',
            'not-has-checked:hover:text-foreground has-checked:text-tertiary-container-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50 has-disabled:cursor-not-allowed has-disabled:text-foreground/40 [&>svg]:size-4.5 [&>svg]:shrink-0',
          )}
        >
          <input
            type="radio" className="sr-only" name={name} value={option.value} checked={option.value === value} disabled={disabled}
            id={option.value === value ? control.id : undefined} onChange={() => onChange(option.value)}
          />
          {option.icon && <Icon name={option.icon} />}
          <span className="truncate">{option.label}</span>
        </label>
      ))}
    </div>
  );
}
