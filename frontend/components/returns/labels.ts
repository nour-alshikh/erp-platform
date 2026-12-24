import type { ReturnModule } from '@/lib/api/returns';

export const returnLabel: Record<ReturnModule, {
  title: string; one: string; arabic: string; party: string; document: string; path: string; permission: string;
  empty: string; refund: string; refundHint: string;
}> = {
  sales: {
    title: 'Sales Returns', one: 'Credit Note', arabic: 'إشعار دائن', party: 'Customer', document: 'Invoice',
    path: '/sales/returns', permission: 'manage-invoices',
    empty: 'No returns yet. Open Invoices and click Return next to a confirmed invoice.',
    refund: 'Pay back to customer', refundHint: 'Creates a payment voucher.',
  },
  purchasing: {
    title: 'Purchase Returns', one: 'Debit Note', arabic: 'إشعار مدين', party: 'Vendor', document: 'Bill',
    path: '/purchasing/returns', permission: 'manage-vendors',
    empty: 'No returns yet. Open Goods Received and click Return next to a confirmed delivery.',
    refund: 'Received back from vendor', refundHint: 'Creates a receipt voucher.',
  },
};

interface Warehouse { id: number; name: string }

/** Someone without the inventory permission cannot list warehouses, but can still use the one the goods left from. */
export const warehouseChoices = (all?: Warehouse[], own?: Warehouse | null): Warehouse[] => all ?? (own ? [own] : []);
