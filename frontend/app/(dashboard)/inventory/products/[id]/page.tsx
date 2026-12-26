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

export default function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const productId = Number(id);

  const { data: product, isLoading: loadingProduct } = useProduct(productId);
  const { data: levels, isLoading: loadingLevels } = useStockLevels();

  const productLevels = levels?.filter((l: any) => l.product?.id === productId) ?? [];

  if (loadingProduct) return <p className="text-muted-foreground">{t('Loading…')}</p>;
  if (!product) return <p className="text-muted-foreground">{t('Product not found.')}</p>;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold mb-4"><bdi>{product.name}</bdi></h1>
        <div className="border rounded-xl p-6 grid grid-cols-2 gap-4 text-sm bg-card">
          <div>
            <span className="text-muted-foreground">{t('SKU')}</span>
            <p className="font-medium">{product.sku ?? '—'}</p>
          </div>
          <div>
            <span className="text-muted-foreground">{t('Barcode')}</span>
            <p className="font-medium">{product.barcode ?? '—'}</p>
          </div>
          <div>
            <span className="text-muted-foreground">{t('Unit of Measure')}</span>
            <p className="font-medium">{product.unit_of_measure ?? '—'}</p>
          </div>
          <div>
            <span className="text-muted-foreground">{t('Reorder Point')}</span>
            <p className="font-medium">{formatNumber(product.reorder_point)}</p>
          </div>
          <div>
            <span className="text-muted-foreground">{t('Cost Price')}</span>
            <p className="font-medium">{formatCents(product.cost_price)}</p>
          </div>
          <div>
            <span className="text-muted-foreground">{t('Selling Price')}</span>
            <p className="font-medium">{formatCents(product.selling_price)}</p>
          </div>
          <div>
            <span className="text-muted-foreground">{t('VAT')}</span>
            <p className="font-medium">{formatNumber(product.effective_tax_rate)}%{product.tax_rate == null && ` ${t('(company rate)')}`}</p>
          </div>
        </div>
      </div>

      <div>
        <h2 className="text-lg font-semibold mb-3">{t('Stock by Warehouse')}</h2>
        {loadingLevels ? (
          <p className="text-muted-foreground">{t('Loading stock levels…')}</p>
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
