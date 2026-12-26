'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import type { Bom } from '@/lib/api/manufacturing';
import { useListState } from '@/lib/hooks/useList';
import { useBoms, useRemoveBom } from '@/lib/hooks/useManufacturing';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { t } from '@/lib/i18n';
import { formatCents, formatNumber } from '@/lib/utils/money';
import { BomForm } from '@/components/manufacturing/BomForm';
import { apiError } from '@/components/forms';
import { ListFilters, ListPager } from '@/components/lists';
import { Button } from '@/components/ui/button';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableEmpty } from '@/components/ui/table';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';

export default function BomsPage() {
  const list = useListState();
  const boms = useBoms(list.filters);
  const remove = useRemoveBom();
  const { hasPermission } = usePermissions();
  const [form, setForm] = useState<Bom | 'new' | null>(null);
  const rows = boms.data?.data;

  function handleRemove(bom: Bom) {
    if (!confirm(t('Delete the bill of materials of {name}? Orders keep their materials.', { name: bom.product.name }))) return;
    remove.mutate(bom.id, { onError: (err) => toast.error(apiError(err)) });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t('Bills of Materials')}</h1>
        {hasPermission('create-inventory') && !form && <Button onClick={() => setForm('new')}><Icon name="post_add" />{t('New Bill of Materials')}</Button>}
      </div>
      {form && <BomForm key={form === 'new' ? 'new' : form.id} bom={form === 'new' ? undefined : form} onClose={() => setForm(null)} />}

      <ListFilters list={list} placeholder={t('Product or material')} />

      {boms.isLoading ? (
        <TableSkeleton />
      ) : (
        <div className="rounded-xl border bg-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Product')}</TableHead>
                <TableHead>{t('Materials')}</TableHead>
                <TableHead className="text-end">{t('Estimated unit cost')}</TableHead>
                <TableHead className="text-end">{t('Selling price')}</TableHead>
                <TableHead className="text-end">{t('Enough for')}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows?.length ? rows.map((b) => (
                <TableRow key={b.id}>
                  <TableCell className="align-top font-medium"><bdi>{b.product.name}</bdi>{b.qty > 1 && <span className="text-muted-foreground"> × {formatNumber(b.qty)}</span>}</TableCell>
                  <TableCell className="min-w-44 whitespace-normal text-sm">
                    <ul>{b.lines.map((l) => <li key={l.product.id}><bdi>{l.product.name}</bdi> × {formatNumber(l.qty)}</li>)}</ul>
                    {b.labour_cost > 0 && <span className="text-muted-foreground">{t('Work: {amount}', { amount: formatCents(b.labour_cost) })}</span>}
                  </TableCell>
                  <TableCell className="align-top text-end font-medium">{formatCents(b.unit_cost)}</TableCell>
                  <TableCell className={`align-top text-end ${b.product.selling_price < b.unit_cost ? 'text-destructive' : ''}`}>{formatCents(b.product.selling_price)}</TableCell>
                  <TableCell className={`align-top text-end ${b.can_make ? '' : 'text-destructive'}`}>{formatNumber(b.can_make)}</TableCell>
                  <TableCell className="align-top">
                    <div className="flex justify-end gap-1">
                      {hasPermission('delete-inventory') && <IconButton icon="delete" label={t('Delete')} variant="danger" pending={remove.isPending} onClick={() => handleRemove(b)} />}
                      {hasPermission('edit-inventory') && <IconButton icon="edit" label={t('Edit')} onClick={() => { setForm(b); window.scrollTo({ top: 0 }); }} />}
                      {hasPermission('create-inventory') && <IconButton icon="precision_manufacturing" label={t('Make it')} href={`/manufacturing/orders?make=${b.product.id}`} />}
                    </div>
                  </TableCell>
                </TableRow>
              )) : (
                <TableEmpty colSpan={6}>
                    {list.filtered ? t('Nothing matches the filters.') : t('No bills of materials yet. Write what each product you make is made of.')}
                  </TableEmpty>
              )}
            </TableBody>
          </Table>
        </div>
      )}
      <ListPager list={list} query={boms} />
      {!!rows?.length && <p className="text-sm text-muted-foreground">{t('The cost is an estimate from the materials in stock today. Each order is recorded at its real cost.')}</p>}
    </div>
  );
}
