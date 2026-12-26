import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';
import { Icon, type IconName } from './icon';

const looks = {
  info:        ['border-info/25 bg-info/10', 'text-info', 'info'],
  success:     ['border-success/25 bg-success/10', 'text-success', 'check_circle'],
  warning:     ['border-warning/25 bg-warning/10', 'text-warning', 'warning'],
  destructive: ['border-destructive/25 bg-destructive/10', 'text-destructive', 'error'],
} satisfies Record<string, [string, string, IconName]>;

/** Something to know or to do before the rest of the page. Its icon says how serious it is. */
export function Notice({ tone = 'info', title, children, className }: { tone?: keyof typeof looks; title?: ReactNode; children?: ReactNode; className?: string }) {
  const [box, ink, icon] = looks[tone];

  return (
    <div data-slot="notice" className={cn('flex gap-3 rounded-xl border p-4 text-sm', box, className)}>
      <Icon name={icon} className={cn('size-5 shrink-0', ink)} />
      <div className="min-w-0 flex-1 space-y-1">
        {title && <p className={cn('font-semibold', ink)}>{title}</p>}
        {children}
      </div>
    </div>
  );
}
