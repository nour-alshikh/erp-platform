'use client';

import { t } from '@/lib/i18n';
import { useSearchParams } from 'next/navigation';
import { useGrn } from '@/lib/hooks/usePurchasing';
import { ReturnForm } from '@/components/returns/ReturnForm';
import { PageSkeleton } from '@/components/ui/PageSkeleton';

interface GrnLine { id: number; product: { name: string } | null; qty_received: number; returned_qty: number; unit_cost: number; tax: number }

export default function NewPurchaseReturnPage() {
  const searchParams = useSearchParams();
  const { data: grn, isLoading } = useGrn(Number(searchParams.get('grn_id')));

  if (isLoading) return <PageSkeleton />;
  if (!grn) return <p className="text-destructive">{t('Choose a delivery first: open Goods Received and click Return.')}</p>;

  return (
    <ReturnForm
      module="purchasing"
      title={t('Return from GRN-{id}', { id: grn.id })}
      note={t('{vendor}. The goods leave {warehouse}, and their cost comes off {bill}.', { vendor: grn.purchase_order?.vendor?.name, warehouse: grn.warehouse?.name, bill: grn.vendor_bill?.bill_number ?? t('the bill') })}
      lines={grn.lines.filter((l: GrnLine) => l.qty_received > 0).map((l: GrnLine) => ({
        id: l.id, name: l.product?.name ?? '—', qty: l.qty_received, returned: l.returned_qty, total: l.qty_received * l.unit_cost, tax: l.tax,
      }))}
      minDate={grn.date}
      backTo="/purchasing/grn"
      toPayload={({ date, notes, lines }) => ({
        date, notes, grn_id: grn.id, lines: lines.map((l) => ({ grn_line_id: l.id, qty: l.qty })),
      })}
    />
  );
}
