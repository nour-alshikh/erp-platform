'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { useTheme } from '@/providers/ThemeProvider';
import { useCompany } from '@/lib/hooks/useSettings';
import { useDirection } from '@/providers/DirectionProvider';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Moon, Sun, X, Languages } from 'lucide-react';

/** A link can need its own permission on top of the group's. */
type NavLink = { label: string; href: string; permission?: string };
type NavGroup = { label: string; permission: string | null; links: NavLink[] };

const navGroups: NavGroup[] = [
  { label: '', permission: null, links: [{ label: 'Dashboard', href: '/dashboard' }] },
  { label: 'HR', permission: 'view-hr', links: [
    { label: 'Employees',  href: '/hr/employees' },
    { label: 'Departments', href: '/hr/departments' },
    { label: 'Attendance', href: '/hr/attendance' },
    { label: 'Leaves',     href: '/hr/leaves' },
    { label: 'Payroll',    href: '/hr/payroll' },
  ] },
  { label: 'Accounting', permission: 'view-accounting', links: [
    { label: 'Chart of Accounts', href: '/accounting/chart-of-accounts' },
    { label: 'Journal Entries',   href: '/accounting/journal-entries' },
    { label: 'Receipts',          href: '/accounting/receipts' },
    { label: 'Payments',          href: '/accounting/payments' },
    { label: 'Ledger',            href: '/accounting/ledger' },
    { label: 'Opening Balances',  href: '/accounting/opening-balances', permission: 'manage-journals' },
  ] },
  { label: 'Inventory', permission: 'view-inventory', links: [
    { label: 'Products',   href: '/inventory/products' },
    { label: 'Warehouses', href: '/inventory/warehouses' },
    { label: 'Stock Movements', href: '/inventory/stock' },
  ] },
  { label: 'Sales', permission: 'view-sales', links: [
    { label: 'Customers',    href: '/sales/customers' },
    { label: 'Quotations',   href: '/sales/quotations' },
    { label: 'Sales Orders', href: '/sales/orders' },
    { label: 'Invoices',     href: '/sales/invoices' },
    { label: 'Returns',      href: '/sales/returns' },
  ] },
  { label: 'Purchasing', permission: 'view-purchasing', links: [
    { label: 'Vendors',         href: '/purchasing/vendors' },
    { label: 'Purchase Orders', href: '/purchasing/purchase-orders' },
    { label: 'Goods Received',  href: '/purchasing/grn' },
    { label: 'Vendor Bills',    href: '/purchasing/bills' },
    { label: 'Returns',         href: '/purchasing/returns' },
  ] },
  { label: 'POS', permission: 'use-pos', links: [
    { label: 'Sessions', href: '/pos/sessions' },
    { label: 'Terminal', href: '/pos/terminal' },
  ] },
  { label: 'Reports', permission: 'view-reports', links: [
    { label: 'Trial Balance',    href: '/reports/trial-balance' },
    { label: 'Income Statement', href: '/reports/income-statement' },
    { label: 'Balance Sheet',    href: '/reports/balance-sheet' },
    { label: 'VAT Return',       href: '/reports/vat-return' },
    { label: 'AR Aging',         href: '/reports/ar-aging' },
    { label: 'AP Aging',         href: '/reports/ap-aging' },
  ] },
  { label: 'Settings', permission: null, links: [
    { label: 'Users',   href: '/settings/users',   permission: 'manage-users' },
    { label: 'Roles',   href: '/settings/roles',   permission: 'manage-users' },
    { label: 'Company', href: '/settings/company', permission: 'manage-company' },
  ] },
];

export function Sidebar({ onClose }: { onClose?: () => void }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const { hasPermission } = usePermissions();
  const { theme, toggle: toggleTheme } = useTheme();
  const { dir, toggle: toggleDir } = useDirection();

  const { data: company } = useCompany();

  const visible = navGroups
    .filter((group) => group.permission === null || hasPermission(group.permission))
    .map((group) => ({ ...group, links: group.links.filter((l) => !l.permission || hasPermission(l.permission)) }))
    .filter((group) => group.links.length > 0);

  return (
    <aside className="w-60 h-full bg-background border-e flex flex-col">
      <div className="p-4 border-b flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-bold text-lg truncate">{company?.name ?? 'ERP System'}</h2>
          <Link href="/account" onClick={onClose} title="My Account" className="block text-xs text-muted-foreground truncate hover:underline">
            {user?.name} · My Account
          </Link>
        </div>
        {onClose && (
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-muted shrink-0"
            aria-label="Close menu"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <nav className="flex-1 p-2 space-y-1 overflow-y-auto">
        {visible.map((group) => (
          <div key={group.label || 'main'} className="pb-2">
            {group.label && (
              <p className="px-3 pt-2 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground/70">
                {group.label}
              </p>
            )}
            {group.links.map((item) => (
              <Link key={item.href} href={item.href} onClick={onClose}>
                <span
                  className={cn(
                    'block px-3 py-1.5 rounded-md text-sm font-medium transition-colors',
                    pathname === item.href || pathname.startsWith(item.href + '/')
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  )}
                >
                  {item.label}
                </span>
              </Link>
            ))}
          </div>
        ))}
      </nav>

      <div className="p-3 border-t space-y-1">
        <div className="flex gap-1">
          <Button
            variant="ghost"
            size="sm"
            className="flex-1 justify-start gap-2"
            onClick={toggleTheme}
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            {theme === 'dark' ? 'Light' : 'Dark'}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="flex-1 justify-start gap-2"
            onClick={toggleDir}
          >
            <Languages className="h-4 w-4" />
            {dir === 'ltr' ? 'AR' : 'EN'}
          </Button>
        </div>
        <Button variant="ghost" size="sm" className="w-full justify-start" onClick={logout}>
          Sign Out
        </Button>
      </div>
    </aside>
  );
}
