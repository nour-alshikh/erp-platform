'use client';

import { Presence } from '@/components/ui/presence';
import { useState } from 'react';
import { confirm } from '@/components/ui/confirm';
import { toast } from 'sonner';
import type { Bom } from '@/lib/api/manufacturing';
import { useListState } from '@/lib/hooks/useList';
import { useBoms, useRemoveBom } from '@/lib/hooks/useManufacturing';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { t } from '@/lib/i18n';
import { formatCents, formatNumber } from '@/lib/utils/money';
import { BomForm } from '@/components/manufacturing/BomForm';
import { apiError } from '@/components/forms';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { DataTable } from '@/components/DataTable';

export default function BomsPage() {
  const list = useListState();
  const boms = useBoms(list.filters);
  const remove = useRemoveBom();
  const { hasPermission } = usePermissions();
  const [form, setForm] = useState<Bom | 'new' | null>(null);
  const rows = boms.data?.data;

  async function handleRemove(bom: Bom) {
    if (!(await confirm({ title: t('Delete the bill of materials of {name}?', { name: bom.product.name }), text: t('Orders keep their materials.'), action: t('Delete'), icon: 'delete', danger: true }))) return;
    remove.mutate(bom.id, { onError: (err) => toast.error(apiError(err)) });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t('Bills of Materials')}</h1>
        {hasPermission('create-inventory') && <Button onClick={() => setForm('new')}><Icon name="post_add" />{t('New Bill of Materials')}</Button>}
      </div>
      <Presence>{form && <BomForm key={form === 'new' ? 'new' : form.id} bom={form === 'new' ? undefined : form} onClose={() => setForm(null)} />}</Presence>

      <DataTable
        list={list} query={boms} placeholder={t('Product or material')}
        empty={t('No bills of materials yet. Write what each product you make is made of.')}
        columns={[
          { label: t('Product'), sort: 'product.name', className: 'align-top', cell: (b) => <span className="font-medium"><bdi>{b.product.name}</bdi>{b.qty > 1 && <span className="text-muted-foreground"> × {formatNumber(b.qty)}</span>}</span> },
          {
            label: t('Materials'), card: 'wide', className: 'min-w-44 whitespace-normal', cell: (b) => (
              <>
                <ul>{b.lines.map((l) => <li key={l.product.id}><bdi>{l.product.name}</bdi> × {formatNumber(l.qty)}</li>)}</ul>
                {b.labour_cost > 0 && <span className="text-muted-foreground">{t('Work: {amount}', { amount: formatCents(b.labour_cost) })}</span>}
              </>
            ),
          },
          { label: t('Estimated unit cost'), end: true, className: 'align-top', cell: (b) => <span className="font-medium">{formatCents(b.unit_cost)}</span> },
          { label: t('Selling price'), sort: 'product.selling_price', end: true, className: 'align-top', cell: (b) => <span className={b.product.selling_price < b.unit_cost ? 'text-destructive' : ''}>{formatCents(b.product.selling_price)}</span> },
          { label: t('Enough for'), end: true, className: 'align-top', cell: (b) => <span className={b.can_make ? '' : 'text-destructive'}>{formatNumber(b.can_make)}</span> },
        ]}
        actions={(b) => [
          hasPermission('create-inventory') && { icon: 'precision_manufacturing', label: t('Make it'), href: `/manufacturing/orders?make=${b.product.id}` },
          hasPermission('edit-inventory') && { icon: 'edit', label: t('Edit'), onSelect: () => { setForm(b); window.scrollTo({ top: 0 }); } },
          hasPermission('delete-inventory') && { icon: 'delete', label: t('Delete'), danger: true, pending: remove.isPending, onSelect: () => handleRemove(b) },
        ]}
      />
      {!!rows?.length && <p className="text-sm text-muted-foreground">{t('The cost is an estimate from the materials in stock today. Each order is recorded at its real cost.')}</p>}
    </div>
  );
}
