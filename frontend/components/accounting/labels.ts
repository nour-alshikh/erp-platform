import { msg } from '@/lib/i18n';
import type { VoucherMethod, VoucherType } from '@/lib/api/vouchers';

export const methodLabel: Record<VoucherMethod, string> = {
  cash: msg('Cash'),
  bank: msg('Bank transfer'),
  cheque: msg('Cheque'),
  card: msg('Card'),
};

export const voucherLabel: Record<VoucherType, { add: string; back: string; paper: string; many: string; path: string }> = {
  receipt: { add: msg('New Receipt Voucher'), back: msg('Back to receipts'), paper: msg('Receipt Voucher · سند قبض'), many: msg('Receipts'), path: '/accounting/receipts' },
  payment: { add: msg('New Payment Voucher'), back: msg('Back to payments'), paper: msg('Payment Voucher · سند صرف'), many: msg('Payments'), path: '/accounting/payments' },
};
