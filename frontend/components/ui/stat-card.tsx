import type { ReactNode } from 'react';
import Link from 'next/link';

import { cn } from '@/lib/utils';
import { cardButtonStyles, cardStyles } from './card';
import { Icon, type IconName } from './icon';
import { Skeleton } from './skeleton';

/** Teal: money in. Orange: money out. Indigo: what is left. Green, amber and red say that a figure is good or bad. Module: only which module it is. */
const tones = {
  teal:   { tile: 'bg-chart-1',     wash: 'from-chart-1/10' },
  orange: { tile: 'bg-chart-2',     wash: 'from-chart-2/10' },
  blue:   { tile: 'bg-info',        wash: 'from-info/10' },
  indigo: { tile: 'bg-chart-4',     wash: 'from-chart-4/10' },
  green:  { tile: 'bg-success',     wash: 'from-success/10' },
  amber:  { tile: 'bg-warning',     wash: 'from-warning/10' },
  red:    { tile: 'bg-destructive', wash: 'from-destructive/10' },
  module: { tile: 'bg-module',      wash: 'from-module/10' },
};

export type StatTone = keyof typeof tones;

/** One figure. `note` is small text under it; `children` reach the edges of the card, such as a chart. With `href` the card opens its details. */
export function StatCard({ label, value, icon, tone, note, loading, href, className, children }: {
  label: string;
  value: ReactNode;
  icon: IconName;
  tone: StatTone;
  note?: ReactNode;
  loading?: boolean;
  href?: string;
  className?: string;
  children?: ReactNode;
}) {
  const { tile, wash } = tones[tone];
  const Box = href ? Link : 'div';

  return (
    <Box href={href as string} data-slot="stat-card" className={cn(href ? cardButtonStyles : cardStyles, '@container flex min-w-0 flex-col overflow-hidden bg-linear-to-bl to-transparent to-60% rtl:bg-linear-to-br', wash, className)}>
      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <p className="pt-1 text-sm text-muted-foreground">{label}</p>
          <span className={cn('shrink-0 rounded-lg p-1.5 text-card', tile)}><Icon name={icon} className="size-5" /></span>
        </div>
        {/* A long amount in a narrow card gets smaller instead of being cut. */}
        <div className="mt-1 text-lg font-bold tabular-nums @[11rem]:text-xl @[13rem]:text-2xl">
          {loading ? <span className="flex h-lh items-center"><Skeleton className="h-3/4 w-32" /></span> : value}
        </div>
        {note && <div className="mt-1 text-sm">{note}</div>}
      </div>
      {children}
    </Box>
  );
}

/** The last line of a report or a paper: what it all comes to. */
export const TotalCard = ({ label, value, className }: { label: string; value: ReactNode; className?: string }) => (
  <div className={cn(cardStyles, 'flex flex-wrap items-center justify-between gap-x-4 bg-accent px-5 py-4 text-lg font-bold text-accent-foreground', className)}>
    <span>{label}</span><span className="text-xl tabular-nums">{value}</span>
  </div>
);
