import type { Locale } from '@/lib/i18n';

/** The section of docs/user-guide that explains each screen. A screen without its own uses the one of the path above it. */
const sections: Record<string, string> = {
  '/hr': 'hr',
  '/hr/employees': 'employees',
  '/hr/departments': 'departments',
  '/hr/attendance': 'attendance',
  '/hr/leaves': 'leaves',
  '/hr/payroll': 'payroll',
  '/accounting': 'accounting',
  '/accounting/journal-entries': 'je',
  '/accounting/receipts': 'vouchers',
  '/accounting/payments': 'vouchers',
  '/accounting/vouchers': 'vouchers',
  '/accounting/bank-accounts': 'bank',
  '/accounting/bank-statements': 'bank',
  '/accounting/currencies': 'currencies',
  '/accounting/ledger': 'ledger',
  '/accounting/opening-balances': 'opening',
  '/assets': 'assets',
  '/budgets': 'budgets',
  '/inventory': 'inventory',
  '/inventory/products': 'products',
  '/inventory/warehouses': 'warehouses',
  '/inventory/stock': 'stock',
  '/manufacturing': 'manufacturing',
  '/crm': 'crm',
  '/sales': 'sales',
  '/sales/customers': 'customers',
  '/sales/quotations': 'quotations',
  '/sales/orders': 'sales-orders',
  '/sales/invoices': 'invoices',
  '/sales/returns': 'sales-returns',
  '/purchasing': 'purchasing',
  '/purchasing/vendors': 'vendors',
  '/purchasing/purchase-orders': 'purchase-orders',
  '/purchasing/grn': 'grn',
  '/purchasing/bills': 'bills',
  '/purchasing/returns': 'purchase-returns',
  '/pos': 'pos',
  '/pos/terminal': 'pos-sale',
  '/reports': 'reports',
  '/reports/sales': 'sales-report',
  '/reports/budget': 'budgets',
  '/reports/vat-return': 'vat',
  '/settings': 'settings',
  '/settings/users': 'users',
  '/settings/roles': 'roles',
  '/settings/company': 'company',
  '/settings/branches': 'branches',
  '/settings/companies': 'companies',
  '/settings/activity': 'activity',
};

/** The guide is in Arabic; the names of the buttons in it follow the language of the screen. */
export function guideUrl(pathname: string, locale: Locale): string {
  let path = pathname;
  while (path && !sections[path]) path = path.slice(0, path.lastIndexOf('/'));

  return `/guide/index.html?names=${locale}#${sections[path] ?? 'start'}`;
}
