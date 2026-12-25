'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { useTheme } from '@/providers/ThemeProvider';
import { useCompany } from '@/lib/hooks/useSettings';
import { useLocale } from '@/providers/LocaleProvider';
import { msg, t } from '@/lib/i18n';
import { NotificationBell } from './NotificationBell';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { guideUrl } from '@/lib/guide';
import { NativeSelect, apiError } from '@/components/forms';
import { Button, buttonVariants } from '@/components/ui/button';
import { CircleHelp, Moon, Sun, X, Languages } from 'lucide-react';

/** A link can need its own permission on top of the group's. */
type NavLink = { label: string; href: string; permission?: string };
type NavGroup = { label: string; permission: string | null; links: NavLink[] };

const navGroups: NavGroup[] = [
  { label: '', permission: null, links: [{ label: msg('Dashboard'), href: '/dashboard' }] },
  { label: msg('HR'), permission: 'view-hr', links: [
    { label: msg('Employees'),  href: '/hr/employees' },
    { label: msg('Departments'), href: '/hr/departments' },
    { label: msg('Attendance'), href: '/hr/attendance' },
    { label: msg('Leaves'),     href: '/hr/leaves' },
    { label: msg('Payroll'),    href: '/hr/payroll' },
  ] },
  { label: msg('Accounting'), permission: 'view-accounting', links: [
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
  { label: msg('Inventory'), permission: 'view-inventory', links: [
    { label: msg('Products'),   href: '/inventory/products' },
    { label: msg('Warehouses'), href: '/inventory/warehouses' },
    { label: msg('Stock Movements'), href: '/inventory/stock' },
  ] },
  { label: msg('Manufacturing'), permission: 'view-inventory', links: [
    { label: msg('Manufacturing Orders'), href: '/manufacturing/orders' },
    { label: msg('Bills of Materials'),   href: '/manufacturing/boms' },
  ] },
  { label: msg('CRM'), permission: 'view-sales', links: [
    { label: msg('Leads'),         href: '/crm/leads' },
    { label: msg('Opportunities'), href: '/crm/opportunities' },
    { label: msg('Follow-ups'),    href: '/crm/follow-ups' },
  ] },
  { label: msg('Sales'), permission: 'view-sales', links: [
    { label: msg('Customers'),    href: '/sales/customers' },
    { label: msg('Quotations'),   href: '/sales/quotations' },
    { label: msg('Sales Orders'), href: '/sales/orders' },
    { label: msg('Invoices'),     href: '/sales/invoices' },
    { label: msg('Returns'),      href: '/sales/returns' },
  ] },
  { label: msg('Purchasing'), permission: 'view-purchasing', links: [
    { label: msg('Vendors'),         href: '/purchasing/vendors' },
    { label: msg('Purchase Orders'), href: '/purchasing/purchase-orders' },
    { label: msg('Goods Received'),  href: '/purchasing/grn' },
    { label: msg('Vendor Bills'),    href: '/purchasing/bills' },
    { label: msg('Returns'),         href: '/purchasing/returns' },
  ] },
  { label: msg('POS'), permission: 'use-pos', links: [
    { label: msg('Sessions'), href: '/pos/sessions' },
    { label: msg('Terminal'), href: '/pos/terminal' },
  ] },
  { label: msg('Reports'), permission: 'view-reports', links: [
    { label: msg('Sales Report'),     href: '/reports/sales' },
    { label: msg('Trial Balance'),    href: '/reports/trial-balance' },
    { label: msg('Income Statement'), href: '/reports/income-statement' },
    { label: msg('Budget vs Actual'), href: '/reports/budget' },
    { label: msg('Balance Sheet'),    href: '/reports/balance-sheet' },
    { label: msg('VAT Return'),       href: '/reports/vat-return' },
    { label: msg('AR Aging'),         href: '/reports/ar-aging' },
    { label: msg('AP Aging'),         href: '/reports/ap-aging' },
  ] },
  { label: msg('Settings'), permission: null, links: [
    { label: msg('Users'),   href: '/settings/users',   permission: 'manage-users' },
    { label: msg('Roles'),   href: '/settings/roles',   permission: 'manage-users' },
    { label: msg('Company'), href: '/settings/company', permission: 'manage-company' },
    { label: msg('Branches'), href: '/settings/branches', permission: 'manage-company' },
    { label: msg('Companies'), href: '/settings/companies', permission: 'manage-companies' },
    { label: msg('Activity Log'), href: '/settings/activity', permission: 'view-activity' },
  ] },
];

export function Sidebar({ onClose }: { onClose?: () => void }) {
  const pathname = usePathname();
  const { user, logout, switchCompany } = useAuth();
  const { hasPermission } = usePermissions();
  const { theme, toggle: toggleTheme } = useTheme();
  const { locale, toggle: toggleLocale } = useLocale();

  const { data: company } = useCompany();

  const visible = navGroups
    .filter((group) => group.permission === null || hasPermission(group.permission))
    .map((group) => ({ ...group, links: group.links.filter((l) => !l.permission || hasPermission(l.permission)) }))
    .filter((group) => group.links.length > 0);

  return (
    <aside className="w-60 h-full bg-background border-e flex flex-col">
      <div className="p-4 border-b flex items-center justify-between gap-2">
        <div className="min-w-0">
          {user && user.companies.length > 1 ? (
            <NativeSelect className="font-bold px-2 truncate" aria-label={t('Company')} value={user.company_id}
              onChange={(e) => switchCompany(Number(e.target.value)).catch((err) => toast.error(apiError(err)))}>
              {user.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </NativeSelect>
          ) : (
            <h2 className="font-bold text-lg truncate">{company?.name ?? user?.companies[0]?.name ?? t('ERP System')}</h2>
          )}
          <Link href="/account" onClick={onClose} title={t('My Account')} className="block text-xs text-muted-foreground truncate hover:underline">
            {t('{name} · My Account', { name: user?.name })}
          </Link>
        </div>
        {!onClose && <NotificationBell align="start" />}
        {onClose && (
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-muted shrink-0"
            aria-label={t('Close menu')}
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
                {t(group.label)}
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
                  {t(item.label)}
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
            {theme === 'dark' ? t('Light') : t('Dark')}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="flex-1 justify-start gap-2"
            onClick={toggleLocale}
          >
            <Languages className="h-4 w-4" />
            {locale === 'en' ? 'العربية' : t('English')}
          </Button>
        </div>
        <div className="flex gap-1">
          <a href={guideUrl(pathname, locale)} target="_blank" rel="noopener" title={t('Explains this screen')} onClick={onClose}
            className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'flex-1 justify-start gap-2')}>
            <CircleHelp className="h-4 w-4" />
            {t('Help')}
          </a>
          <Button variant="ghost" size="sm" className="flex-1 justify-start" onClick={logout}>
            {t('Sign Out')}
          </Button>
        </div>
      </div>
    </aside>
  );
}
