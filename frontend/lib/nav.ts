import {
  Boxes, ChartColumn, Factory, Handshake, Landmark, LayoutDashboard, ReceiptText, Settings, ShoppingCart, Store, Users, type LucideIcon,
} from 'lucide-react';
import { msg } from '@/lib/i18n';
import { usePermissions } from '@/lib/hooks/usePermissions';

/** A link can need its own permission on top of the group's. */
export type NavLink = { label: string; href: string; permission?: string };
/** A group is open and marked on every screen under its `paths`, also on those that have no link of their own. */
export type NavGroup = { label: string; icon: LucideIcon; paths: string[]; permission: string | null; links: NavLink[] };

const navGroups: NavGroup[] = [
  { label: msg('Dashboard'), icon: LayoutDashboard, paths: ['/dashboard'], permission: null, links: [{ label: msg('Dashboard'), href: '/dashboard' }] },
  { label: msg('HR'), icon: Users, paths: ['/hr'], permission: 'view-hr', links: [
    { label: msg('Employees'),  href: '/hr/employees' },
    { label: msg('Departments'), href: '/hr/departments' },
    { label: msg('Attendance'), href: '/hr/attendance' },
    { label: msg('Leaves'),     href: '/hr/leaves' },
    { label: msg('Payroll'),    href: '/hr/payroll' },
  ] },
  { label: msg('Accounting'), icon: Landmark, paths: ['/accounting', '/assets', '/budgets'], permission: 'view-accounting', links: [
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
  { label: msg('Inventory'), icon: Boxes, paths: ['/inventory'], permission: 'view-inventory', links: [
    { label: msg('Products'),   href: '/inventory/products' },
    { label: msg('Warehouses'), href: '/inventory/warehouses' },
    { label: msg('Stock Movements'), href: '/inventory/stock' },
  ] },
  { label: msg('Manufacturing'), icon: Factory, paths: ['/manufacturing'], permission: 'view-inventory', links: [
    { label: msg('Manufacturing Orders'), href: '/manufacturing/orders' },
    { label: msg('Bills of Materials'),   href: '/manufacturing/boms' },
  ] },
  { label: msg('CRM'), icon: Handshake, paths: ['/crm'], permission: 'view-sales', links: [
    { label: msg('Leads'),         href: '/crm/leads' },
    { label: msg('Opportunities'), href: '/crm/opportunities' },
    { label: msg('Follow-ups'),    href: '/crm/follow-ups' },
  ] },
  { label: msg('Sales'), icon: ReceiptText, paths: ['/sales'], permission: 'view-sales', links: [
    { label: msg('Customers'),    href: '/sales/customers' },
    { label: msg('Quotations'),   href: '/sales/quotations' },
    { label: msg('Sales Orders'), href: '/sales/orders' },
    { label: msg('Invoices'),     href: '/sales/invoices' },
    { label: msg('Returns'),      href: '/sales/returns' },
  ] },
  { label: msg('Purchasing'), icon: ShoppingCart, paths: ['/purchasing'], permission: 'view-purchasing', links: [
    { label: msg('Vendors'),         href: '/purchasing/vendors' },
    { label: msg('Purchase Orders'), href: '/purchasing/purchase-orders' },
    { label: msg('Goods Received'),  href: '/purchasing/grn' },
    { label: msg('Vendor Bills'),    href: '/purchasing/bills' },
    { label: msg('Returns'),         href: '/purchasing/returns' },
  ] },
  { label: msg('POS'), icon: Store, paths: ['/pos'], permission: 'use-pos', links: [
    { label: msg('Sessions'), href: '/pos/sessions' },
    { label: msg('Terminal'), href: '/pos/terminal' },
  ] },
  { label: msg('Reports'), icon: ChartColumn, paths: ['/reports'], permission: 'view-reports', links: [
    { label: msg('Sales Report'),     href: '/reports/sales' },
    { label: msg('Trial Balance'),    href: '/reports/trial-balance' },
    { label: msg('Income Statement'), href: '/reports/income-statement' },
    { label: msg('Budget vs Actual'), href: '/reports/budget' },
    { label: msg('Balance Sheet'),    href: '/reports/balance-sheet' },
    { label: msg('VAT Return'),       href: '/reports/vat-return' },
    { label: msg('AR Aging'),         href: '/reports/ar-aging' },
    { label: msg('AP Aging'),         href: '/reports/ap-aging' },
  ] },
  { label: msg('Settings'), icon: Settings, paths: ['/settings'], permission: null, links: [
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
    .map((group) => ({ ...group, links: group.links.filter((l) => !l.permission || hasPermission(l.permission)) }))
    .filter((group) => group.links.length > 0);
}

export const isUnder = (pathname: string, path: string) => pathname === path || pathname.startsWith(`${path}/`);
