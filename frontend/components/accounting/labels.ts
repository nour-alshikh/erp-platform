import type { VoucherMethod, VoucherType } from '@/lib/api/vouchers';

export const methodLabel: Record<VoucherMethod, string> = {
  cash: 'Cash',
  bank: 'Bank transfer',
  cheque: 'Cheque',
  card: 'Card',
};

export const voucherLabel: Record<VoucherType, { one: string; many: string; path: string }> = {
  receipt: { one: 'Receipt Voucher', many: 'Receipts', path: '/accounting/receipts' },
  payment: { one: 'Payment Voucher', many: 'Payments', path: '/accounting/payments' },
};
