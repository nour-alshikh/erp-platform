import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

export const columnClasses = { 2: '', 3: 'sm:grid-cols-3', 4: 'sm:grid-cols-4' };

/** What is known about a record: pairs of a label and a value. An empty value is left out; pass '—' to keep its label. */
export function DetailList({ items, columns = 3, className }: { items: readonly (readonly [string, ReactNode])[]; columns?: 2 | 3 | 4; className?: string }) {
  return (
    <dl className={cn('grid grid-cols-2 gap-x-6 gap-y-5 text-sm', columnClasses[columns], className)}>
      {items.filter(([, value]) => value).map(([label, value]) => (
        <div key={label} className="min-w-0"><dt className="text-muted-foreground">{label}</dt><dd className="mt-0.5 font-medium wrap-break-word">{value}</dd></div>
      ))}
    </dl>
  );
}
