'use client';

import { useState } from 'react';
import Link from 'next/link';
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
import { Button, buttonVariants } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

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
        {hasPermission('create-inventory') && !form && <Button onClick={() => setForm('new')}>{t('+ New Bill of Materials')}</Button>}
      </div>
      {form && <BomForm key={form === 'new' ? 'new' : form.id} bom={form === 'new' ? undefined : form} onClose={() => setForm(null)} />}

      <ListFilters list={list} placeholder={t('Product or material')} />

      {boms.isLoading ? (
        <p className="text-muted-foreground">{t('Loading…')}</p>
      ) : (
        <div className="border rounded-lg overflow-hidden">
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
                      {hasPermission('delete-inventory') && <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" disabled={remove.isPending} onClick={() => handleRemove(b)}>{t('Delete')}</Button>}
                      {hasPermission('edit-inventory') && <Button size="sm" variant="ghost" onClick={() => { setForm(b); window.scrollTo({ top: 0 }); }}>{t('Edit')}</Button>}
                      {hasPermission('create-inventory') && <Link href={`/manufacturing/orders?make=${b.product.id}`} className={buttonVariants({ size: 'sm', variant: 'outline' })}>{t('Make it')}</Link>}
                    </div>
                  </TableCell>
                </TableRow>
              )) : (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                    {list.filtered ? t('Nothing matches the filters.') : t('No bills of materials yet. Write what each product you make is made of.')}
                  </TableCell>
                </TableRow>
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
