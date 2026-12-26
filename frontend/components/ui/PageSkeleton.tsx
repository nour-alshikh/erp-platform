import { t } from '@/lib/i18n';
import { cardStyles } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { cn } from '@/lib/utils';

/** Stands where the page of one record will be until it arrives: its title, its details and its lines. */
export const PageSkeleton = () => (
  <div role="status" className="space-y-6">
    <span className="sr-only">{t('Loading…')}</span>
    <div className="flex items-center justify-between gap-4"><Skeleton className="h-8 w-56" /><Skeleton className="h-10 w-28" /></div>
    <div className={cn(cardStyles, 'grid grid-cols-2 gap-5 p-5 md:grid-cols-4')}>
      {Array.from({ length: 8 }, (_, i) => <div key={i} className="space-y-2"><Skeleton className="h-3 w-1/2" /><Skeleton className="h-4 w-4/5" /></div>)}
    </div>
    <TableSkeleton rows={4} />
  </div>
);
