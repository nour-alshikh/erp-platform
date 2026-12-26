'use client';

import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { filesApi } from '@/lib/api/files';
import type { Filters } from '@/lib/api/list';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { apiError } from '@/components/forms';
import { ActionMenu } from '@/components/ui/action-menu';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';

const useExport = (name: string, filters: Filters) => useMutation({
  mutationFn: (format: 'xlsx' | 'csv') => filesApi.export(name, format, filters),
  onError: (e) => toast.error(apiError(e, t('Could not export. Try again.'))),
});

/** The same as `ExportButtons` behind one button, for the row above a list. */
export function ExportMenu({ name, filters = {} }: { name: string; filters?: Filters }) {
  const save = useExport(name, filters);
  return (
    <ActionMenu label={t('Download the list')} variant="outline" size="icon" loading={save.isPending} actions={[
      { icon: 'table_view', label: t('Download as an Excel file'), onSelect: () => save.mutate('xlsx') },
      { icon: 'description', label: t('Download as a CSV file'), onSelect: () => save.mutate('csv') },
    ]}>
      <Icon name="download" />
    </ActionMenu>
  );
}

/** Downloads the list or report on screen, with the same filters and all its pages. */
export function ExportButtons({ name, filters = {}, disabled, className }: {
  name: string;
  filters?: Filters;
  disabled?: boolean;
  className?: string;
}) {
  const save = useExport(name, filters);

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
