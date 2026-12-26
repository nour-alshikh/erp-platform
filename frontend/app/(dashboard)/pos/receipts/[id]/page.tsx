'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { usePosSale } from '@/lib/hooks/usePOS';
import { useCompany } from '@/lib/hooks/useSettings';
import { formatCents, formatNumber } from '@/lib/utils/money';
import { t } from '@/lib/i18n';
import { formatDateTime } from '@/lib/utils/dates';
import { AmountRow } from '@/components/layout/PaperHeader';
import { Button, buttonVariants } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { AmountsSkeleton, PageSkeleton, TextSkeleton } from '@/components/ui/skeletons';

export default function ReceiptPage() {
  const { id } = useParams<{ id: string }>();
  const { data: sale, isLoading } = usePosSale(Number(id));
  const { data: company } = useCompany();

  if (isLoading) return (
    <PageSkeleton title={null} actions={['w-36', 'w-28', 'w-28']}>
      <div className="w-[72mm] space-y-3 rounded-lg border p-3">
        <div className="flex flex-col items-center"><TextSkeleton className="w-28" /><TextSkeleton line="h-4" className="h-2.5 w-40" /></div>
        <div className="border-y border-dashed py-2"><TextSkeleton line="h-4" className="h-2.5 w-24" /><TextSkeleton line="h-4" className="h-2.5 w-36" /></div>
        <AmountsSkeleton rows={4} />
        <div className="border-t border-dashed pt-2"><AmountsSkeleton rows={3} /></div>
        <TextSkeleton line="h-4" className="mx-auto h-2.5" />
      </div>
    </PageSkeleton>
  );
  if (!sale) return <p className="text-destructive">{t('Receipt not found.')}</p>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 print:hidden">
        <Button onClick={() => window.print()}><Icon name="print" />{t('Print receipt')}</Button>
        <Link href="/pos/terminal" className={buttonVariants({ variant: 'outline' })}><Icon name="point_of_sale" />{t('Terminal')}</Link>
        <Link href="/pos/sessions" className={buttonVariants({ variant: 'ghost' })}><Icon name="history" />{t('Sessions')}</Link>
      </div>

      {/* As wide as an 80 mm roll */}
      <div className="w-[72mm] border rounded-lg p-3 text-xs space-y-3 print:border-0 print:p-0">
        <div className="text-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- a data URI, nothing for next/image to optimise */}
          {company?.logo && <img src={company.logo} alt="" className="mx-auto max-h-14 max-w-32 object-contain" />}
          <p className="text-sm font-bold">{company?.name}</p>
          <p className="whitespace-pre-line"><bdi>{company?.address}</bdi></p>
          {company?.tax_number && <p>{t('Tax No. {taxNumber}', { taxNumber: company.tax_number })}</p>}
        </div>

        <div className="border-y border-dashed py-2">
          <p className="font-mono">{sale.transaction_number}</p>
          <p>{formatDateTime(sale.date)}{sale.cashier && ` · ${sale.cashier}`}</p>
          {sale.status === 'voided' && <p className="font-bold">{t('VOIDED')}</p>}
        </div>

        <div className="space-y-1">
          {sale.lines.map((l) => (
            <div key={l.id}>
              <p className="font-medium"><bdi>{l.product?.name}</bdi></p>
              <p className="flex justify-between"><span>{formatNumber(l.qty)} × {formatCents(l.unit_price)}</span><span>{formatCents(l.qty * l.unit_price)}</span></p>
            </div>
          ))}
        </div>

        <div className="border-t border-dashed pt-2">
          <AmountRow label={t('Subtotal')} value={formatCents(sale.subtotal)} />
          {sale.discount > 0 && <AmountRow label={t('Discount')} value={`−${formatCents(sale.discount)}`} />}
          {sale.tax > 0 && <AmountRow label={t('VAT')} value={formatCents(sale.tax)} />}
          <AmountRow label={t('Total')} value={formatCents(sale.total, company?.currency)} bold />
          {sale.payments.map((p) => <AmountRow key={p.id} label={p.method === 'card' ? t('Card') : t('Cash')} value={formatCents(p.amount)} />)}
        </div>

        <p className="text-center">{t('Thank you · شكرًا لزيارتكم')}</p>
      </div>
    </div>
  );
}
