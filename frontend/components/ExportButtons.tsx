'use client';

import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { filesApi } from '@/lib/api/files';
import type { Filters } from '@/lib/api/list';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { apiError } from '@/components/forms';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';

/** Downloads the list or report on screen, with the same filters and all its pages. */
export function ExportButtons({ name, filters = {}, disabled, className }: {
  name: string;
  filters?: Filters;
  disabled?: boolean;
  className?: string;
}) {
  const save = useMutation({
    mutationFn: (format: 'xlsx' | 'csv') => filesApi.export(name, format, filters),
    onError: (e) => toast.error(apiError(e, t('Could not export. Try again.'))),
  });

  return (
    <div className={cn('flex gap-1 print:hidden', className)}>
      <Button variant="outline" title={t('Download as an Excel file')} disabled={disabled} pending={save.isPending} onClick={() => save.mutate('xlsx')}>
        <Icon name="table_view" />{save.isPending && save.variables === 'xlsx' ? t('Preparing…') : 'Excel'}
      </Button>
      <Button variant="outline" title={t('Download as a CSV file')} disabled={disabled} pending={save.isPending} onClick={() => save.mutate('csv')}>
        <Icon name="description" />{save.isPending && save.variables === 'csv' ? t('Preparing…') : 'CSV'}
      </Button>
    </div>
  );
}
