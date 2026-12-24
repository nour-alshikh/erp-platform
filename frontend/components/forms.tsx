'use client';

import type { ReactNode, SelectHTMLAttributes } from 'react';
import { t } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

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

/** Native <select> styled like the shadcn Input. */
export function NativeSelect({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={cn(
        'h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
        className,
      )}
    >
      {children}
    </select>
  );
}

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
    <div className="border rounded-xl p-6 bg-muted/20 space-y-4">
      <h2 className="font-semibold">{title}</h2>
      <form onSubmit={onSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {children}
        <div className="sm:col-span-2 flex gap-2">
          <Button type="submit" disabled={pending}>
            {pending ? t('Saving…') : submitLabel}
          </Button>
          <Button type="button" variant="ghost" onClick={onCancel}>
            {t('Cancel')}
          </Button>
        </div>
      </form>
    </div>
  );
}

export const today = () => new Date().toISOString().slice(0, 10);
