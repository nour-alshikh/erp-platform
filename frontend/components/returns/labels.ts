import { msg } from '@/lib/i18n';
import type { ReturnModule } from '@/lib/api/returns';

export const returnLabel: Record<ReturnModule, {
  title: string; add: string; back: string; paper: string; useCredit: string; party: string; document: string; path: string; permission: string;
  empty: string; search: string; refund: string; refundHint: string; cancelHint: string;
}> = {
  sales: {
    search: msg('Number, customer or invoice'),
    title: msg('Sales Returns'), add: msg('New Credit Note'), back: msg('Back to sales returns'), paper: msg('Credit Note · إشعار دائن'),
    useCredit: msg('Use {amount} on another invoice'), party: msg('Customer'), document: msg('Invoice'),
    path: '/sales/returns', permission: 'manage-invoices',
    empty: msg('No returns yet. Open Invoices and click Return next to a confirmed invoice.'),
    refund: msg('Pay back to customer'), refundHint: msg('Creates a payment voucher.'),
    cancelHint: msg('Cancel {number}? The goods leave the warehouse again, a reversing entry is posted, and the customer owes the amount again.'),
  },
  purchasing: {
    search: msg('Number, vendor or bill'),
    title: msg('Purchase Returns'), add: msg('New Debit Note'), back: msg('Back to purchase returns'), paper: msg('Debit Note · إشعار مدين'),
    useCredit: msg('Use {amount} on another bill'), party: msg('Vendor'), document: msg('Bill'),
    path: '/purchasing/returns', permission: 'manage-vendors',
    empty: msg('No returns yet. Open Goods Received and click Return next to a confirmed delivery.'),
    refund: msg('Received back from vendor'), refundHint: msg('Creates a receipt voucher.'),
    cancelHint: msg('Cancel {number}? The goods come back to the warehouse, a reversing entry is posted, and you owe the vendor the amount again.'),
  },
};

interface Warehouse { id: number; name: string }

/** Someone without the inventory permission cannot list warehouses, but can still use the one the goods left from. */
export const warehouseChoices = (all?: Warehouse[], own?: Warehouse | null): Warehouse[] => all ?? (own ? [own] : []);
