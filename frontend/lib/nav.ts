import type { IconName } from '@/components/ui/icon';
import { msg } from '@/lib/i18n';
import { usePermissions } from '@/lib/hooks/usePermissions';

/** A link can need its own permission on top of the group's. */
export type NavLink = { label: string; href: string; permission?: string; exact?: boolean };
/**
 * A group is open and marked on every screen under its `paths`, also on those that have no link of their own.
 * `module` names its colour (`data-module` in globals.css), and `overview` is its first page, if it has one.
 */
export type NavGroup = { module: string; label: string; icon: IconName; overview?: string; paths: string[]; permission: string | null; links: NavLink[] };

const navGroups: NavGroup[] = [
  { module: 'dashboard', label: msg('Dashboard'), icon: 'dashboard', paths: ['/dashboard'], permission: null, links: [{ label: msg('Dashboard'), href: '/dashboard' }] },
  { module: 'hr', label: msg('HR'), icon: 'groups', overview: '/hr', paths: ['/hr'], permission: 'view-hr', links: [
    { label: msg('Employees'),  href: '/hr/employees' },
    { label: msg('Departments'), href: '/hr/departments' },
    { label: msg('Attendance'), href: '/hr/attendance' },
    { label: msg('Leaves'),     href: '/hr/leaves' },
    { label: msg('Payroll'),    href: '/hr/payroll' },
  ] },
  { module: 'accounting', label: msg('Accounting'), icon: 'account_balance', overview: '/accounting', paths: ['/accounting', '/assets', '/budgets'], permission: 'view-accounting', links: [
    { label: msg('Chart of Accounts'), href: '/accounting/chart-of-accounts' },
    { label: msg('Journal Entries'),   href: '/accounting/journal-entries' },
    { label: msg('Receipts'),          href: '/accounting/receipts' },
    { label: msg('Payments'),          href: '/accounting/payments' },
    { label: msg('Bank Accounts'),     href: '/accounting/bank-accounts' },
    { label: msg('Fixed Assets'),      href: '/assets/fixed-assets' },
    { label: msg('Budgets'),           href: '/budgets' },
    { label: msg('Currencies'),        href: '/accounting/currencies' },
    { label: msg('Ledger'),            href: '/accounting/ledger' },
    { label: msg('Opening Balances'),  href: '/accounting/opening-balances', permission: 'manage-journals' },
  ] },
  { module: 'inventory', label: msg('Inventory'), icon: 'inventory_2', overview: '/inventory', paths: ['/inventory'], permission: 'view-inventory', links: [
    { label: msg('Products'),   href: '/inventory/products' },
    { label: msg('Warehouses'), href: '/inventory/warehouses' },
    { label: msg('Stock Movements'), href: '/inventory/stock' },
  ] },
  { module: 'manufacturing', label: msg('Manufacturing'), icon: 'precision_manufacturing', paths: ['/manufacturing'], permission: 'view-inventory', links: [
    { label: msg('Manufacturing Orders'), href: '/manufacturing/orders' },
    { label: msg('Bills of Materials'),   href: '/manufacturing/boms' },
  ] },
  { module: 'crm', label: msg('CRM'), icon: 'handshake', overview: '/crm', paths: ['/crm'], permission: 'view-sales', links: [
    { label: msg('Leads'),         href: '/crm/leads' },
    { label: msg('Opportunities'), href: '/crm/opportunities' },
    { label: msg('Follow-ups'),    href: '/crm/follow-ups' },
  ] },
  { module: 'sales', label: msg('Sales'), icon: 'receipt_long', overview: '/sales', paths: ['/sales'], permission: 'view-sales', links: [
    { label: msg('Customers'),    href: '/sales/customers' },
    { label: msg('Quotations'),   href: '/sales/quotations' },
    { label: msg('Sales Orders'), href: '/sales/orders' },
    { label: msg('Invoices'),     href: '/sales/invoices' },
    { label: msg('Returns'),      href: '/sales/returns' },
  ] },
  { module: 'purchasing', label: msg('Purchasing'), icon: 'shopping_cart', overview: '/purchasing', paths: ['/purchasing'], permission: 'view-purchasing', links: [
    { label: msg('Vendors'),         href: '/purchasing/vendors' },
    { label: msg('Purchase Orders'), href: '/purchasing/purchase-orders' },
    { label: msg('Goods Received'),  href: '/purchasing/grn' },
    { label: msg('Vendor Bills'),    href: '/purchasing/bills' },
    { label: msg('Returns'),         href: '/purchasing/returns' },
  ] },
  { module: 'pos', label: msg('POS'), icon: 'storefront', paths: ['/pos'], permission: 'use-pos', links: [
    { label: msg('Sessions'), href: '/pos/sessions' },
    { label: msg('Terminal'), href: '/pos/terminal' },
  ] },
  { module: 'reports', label: msg('Reports'), icon: 'bar_chart', paths: ['/reports'], permission: 'view-reports', links: [
    { label: msg('Sales Report'),     href: '/reports/sales' },
    { label: msg('Trial Balance'),    href: '/reports/trial-balance' },
    { label: msg('Income Statement'), href: '/reports/income-statement' },
    { label: msg('Budget vs Actual'), href: '/reports/budget' },
    { label: msg('Balance Sheet'),    href: '/reports/balance-sheet' },
    { label: msg('VAT Return'),       href: '/reports/vat-return' },
    { label: msg('AR Aging'),         href: '/reports/ar-aging' },
    { label: msg('AP Aging'),         href: '/reports/ap-aging' },
  ] },
  { module: 'settings', label: msg('Settings'), icon: 'settings', paths: ['/settings'], permission: null, links: [
    { label: msg('Users'),   href: '/settings/users',   permission: 'manage-users' },
    { label: msg('Roles'),   href: '/settings/roles',   permission: 'manage-users' },
    { label: msg('Company'), href: '/settings/company', permission: 'manage-company' },
    { label: msg('Branches'), href: '/settings/branches', permission: 'manage-company' },
    { label: msg('Companies'), href: '/settings/companies', permission: 'manage-companies' },
    { label: msg('Activity Log'), href: '/settings/activity', permission: 'view-activity' },
  ] },
];

/** The parts of the menu the user may open. */
export function useNav(): NavGroup[] {
  const { hasPermission } = usePermissions();

  return navGroups
    .filter((group) => group.permission === null || hasPermission(group.permission))
    .map((group) => ({ ...group, links: [
      ...(group.overview ? [{ label: msg('Overview'), href: group.overview, exact: true }] : []),
      ...group.links.filter((l) => !l.permission || hasPermission(l.permission)),
    ] }))
    .filter((group) => group.links.length > 0);
}

export const isUnder = (pathname: string, path: string) => pathname === path || pathname.startsWith(`${path}/`);

/** The group a screen belongs to. */
export const groupOf = (groups: NavGroup[], pathname: string) => groups.find((group) => group.paths.some((path) => isUnder(pathname, path)));
