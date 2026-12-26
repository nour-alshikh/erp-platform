import { t } from '@/lib/i18n';
import { Skeleton } from '@/components/ui/skeleton';

/** Stands where a list will be until it arrives. */
export function TableSkeleton({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div role="status" className="divide-y overflow-hidden rounded-xl border bg-card">
      <span className="sr-only">{t('Loading…')}</span>
      {Array.from({ length: rows + 1 }).map((_, i) => (
        <div key={i} className={i ? 'flex gap-6 px-4 py-3.5' : 'flex gap-6 bg-muted/60 px-4 py-3.5'}>
          {Array.from({ length: cols }).map((_, j) => <Skeleton key={j} className="h-4 flex-1" />)}
        </div>
      ))}
    </div>
  );
}
