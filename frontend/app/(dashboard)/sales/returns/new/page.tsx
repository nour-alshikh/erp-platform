'use client';

import { t } from '@/lib/i18n';
import { useSearchParams } from 'next/navigation';
import { useInvoice } from '@/lib/hooks/useSales';
import { useWarehouses } from '@/lib/hooks/useInventory';
import { warehouseChoices } from '@/components/returns/labels';
import { ReturnForm } from '@/components/returns/ReturnForm';
import { PageSkeleton } from '@/components/ui/PageSkeleton';

interface InvoiceLine { id: number; product: { name: string } | null; qty: number; returned_qty: number; total: number; tax: number }

export default function NewSalesReturnPage() {
  const searchParams = useSearchParams();
  const { data: invoice, isLoading } = useInvoice(Number(searchParams.get('invoice_id')));
  const { data: warehouses, isLoading: warehousesLoading } = useWarehouses();

  if (isLoading || warehousesLoading) return <PageSkeleton />;
  if (!invoice) return <p className="text-destructive">{t('Choose an invoice first: open Invoices and click Return.')}</p>;

  return (
    <ReturnForm
      module="sales"
      title={t('Return from {invoiceNumber}', { invoiceNumber: invoice.invoice_number })}
      note={t('{customer}. The value comes off what is unpaid on this invoice; anything above that stays as credit for the customer.', { customer: invoice.customer?.name })}
      lines={invoice.lines.map((l: InvoiceLine) => ({
        id: l.id, name: l.product?.name ?? '—', qty: l.qty, returned: l.returned_qty, total: l.total, tax: l.tax,
      }))}
      minDate={invoice.date}
      warehouses={warehouseChoices(warehouses, invoice.warehouse)}
      initialWarehouseId={invoice.warehouse?.id}
      backTo="/sales/invoices"
      toPayload={({ warehouseId, lines, ...form }) => ({
        ...form, invoice_id: invoice.id, warehouse_id: warehouseId,
        lines: lines.map((l) => ({ invoice_line_id: l.id, qty: l.qty })),
      })}
    />
  );
}
