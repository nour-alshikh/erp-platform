'use client';

import { t } from '@/lib/i18n';
import { useParams } from 'next/navigation';
import { useProduct } from '@/lib/hooks/useInventory';
import { useStockLevels } from '@/lib/hooks/useInventory';
import { formatCents, formatNumber } from '@/lib/utils/money';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Card } from '@/components/ui/card';
import { DetailList } from '@/components/ui/detail-list';
import { DetailsSkeleton, PageSkeleton, SectionSkeleton, TableSkeleton, Waiting } from '@/components/ui/skeletons';

export default function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const productId = Number(id);

  const { data: product, isLoading: loadingProduct } = useProduct(productId);
  const { data: levels, isLoading: loadingLevels } = useStockLevels();

  const productLevels = levels?.filter((l: any) => l.product?.id === productId) ?? [];

  if (loadingProduct) return (
    <PageSkeleton>
      <Card><DetailsSkeleton count={7} /></Card>
      <SectionSkeleton title={t('Stock by Warehouse')} cols="ttnnn" rows={3} />
    </PageSkeleton>
  );
  if (!product) return <p className="text-muted-foreground">{t('Product not found.')}</p>;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold mb-4"><bdi>{product.name}</bdi></h1>
        <Card>
          <DetailList items={[
            [t('SKU'), product.sku ?? '—'],
            [t('Barcode'), product.barcode ?? '—'],
            [t('Unit of Measure'), product.unit_of_measure ?? '—'],
            [t('Reorder Point'), formatNumber(product.reorder_point)],
            [t('Cost Price'), formatCents(product.cost_price)],
            [t('Selling Price'), formatCents(product.selling_price)],
            [t('VAT'), `${formatNumber(product.effective_tax_rate)}%${product.tax_rate == null ? ` ${t('(company rate)')}` : ''}`],
          ]} />
        </Card>
      </div>

      <div>
        <h2 className="text-lg font-semibold mb-3">{t('Stock by Warehouse')}</h2>
        {loadingLevels ? (
          <Waiting><TableSkeleton cols="ttnnn" rows={3} /></Waiting>
        ) : (
          <div className="rounded-xl border bg-card overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('Warehouse')}</TableHead>
                  <TableHead>{t('Location')}</TableHead>
                  <TableHead className="text-end">{t('Qty on Hand')}</TableHead>
                  <TableHead className="text-end">{t('Reserved')}</TableHead>
                  <TableHead className="text-end">{t('Free')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {productLevels.length ? (
                  productLevels.map((l: any, i: number) => (
                    <TableRow key={i}>
                      <TableCell className="font-medium">{l.warehouse?.name}</TableCell>
                      <TableCell><bdi>{l.warehouse?.location ?? '—'}</bdi></TableCell>
                      <TableCell className="text-end">{formatNumber(l.qty)}</TableCell>
                      <TableCell className="text-end">{l.reserved ? formatNumber(l.reserved) : '—'}</TableCell>
                      <TableCell className="text-end">{formatNumber(l.free)}</TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground py-6">
                      {t('No stock recorded for this product.')}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </div>
  );
}
