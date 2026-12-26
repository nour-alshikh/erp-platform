'use client';

import { useState } from 'react';
import Link from 'next/link';
import type { AppNotification } from '@/lib/api/notifications';
import { useMarkRead, useNotifications } from '@/lib/hooks/useNotifications';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { t, term } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { formatCents, formatNumber } from '@/lib/utils/money';
import { cn } from '@/lib/utils';
import { monthOf } from '@/components/assets/DepreciationDue';
import { Button, buttonVariants } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';

function describe(n: AppNotification): { title: string; detail: string } {
  switch (n.type) {
    case 'low_stock':
      return {
        title: t('Low stock: {product}', { product: n.data.product_name }),
        detail: t('{qty} left in {warehouse}. Reorder at {point}.', {
          qty: formatNumber(n.data.qty), warehouse: n.data.warehouse_name, point: formatNumber(n.data.reorder_point),
        }),
      };
    case 'invoice_overdue':
      return {
        title: t('Overdue invoice {number}', { number: n.data.number }),
        detail: t('{party} owes {amount} since {date}', { party: n.data.party, amount: formatCents(n.data.amount, n.data.currency), date: formatDate(n.data.due_date) }),
      };
    case 'bill_due':
      return {
        title: n.data.days < 0 ? t('Overdue vendor bill {number}', { number: n.data.number }) : t('Vendor bill {number} is due soon', { number: n.data.number }),
        detail: t('{amount} to {party}, due {date}', { party: n.data.party, amount: formatCents(n.data.amount, n.data.currency), date: formatDate(n.data.due_date) }),
      };
    case 'leave_pending':
      return {
        title: t('Leave request from {employee}', { employee: n.data.employee }),
        detail: t('{type}: {from} to {to}', { type: n.data.type, from: formatDate(n.data.from), to: formatDate(n.data.to) }),
      };
    case 'follow_up_due':
      return {
        title: t('{type} with {party}', { type: term(n.data.type), party: n.data.party }),
        detail: [formatDate(n.data.due_on), n.data.notes].filter(Boolean).join(' · '),
      };
    case 'depreciation_due':
      return {
        title: t('Depreciation of {month} is not recorded', { month: monthOf(n.data.month) }),
        detail: t('{amount} for the fixed assets', { amount: formatCents(n.data.amount) }),
      };
    case 'over_budget':
      return {
        title: t('Over budget: {account}', { account: n.data.branch ? `${n.data.account} · ${n.data.branch}` : n.data.account }),
        detail: t('Spent {actual} this year. The budget until the end of this month is {budget}.', { actual: formatCents(n.data.actual), budget: formatCents(n.data.budget) }),
      };
  }
}

/** Alerts about stock, invoices, bills, leaves, follow-ups, depreciation and budgets. Each opens the record it is about. */
export function NotificationBell() {
  const { data: all = [] } = useNotifications();
  const { hasPermission } = usePermissions();
  const markRead = useMarkRead();
  const [open, setOpen] = useState(false);
  const unread = all.filter((n) => !n.read);

  /** Null when the user is told about something they cannot open. */
  function linkOf(n: AppNotification): string | null {
    switch (n.type) {
      case 'low_stock': return hasPermission('view-inventory') ? `/inventory/products?search=${encodeURIComponent(n.data.product_name)}` : null;
      case 'invoice_overdue': return hasPermission('view-sales') ? `/sales/invoices?search=${encodeURIComponent(n.data.number)}` : '/reports/ar-aging';
      case 'bill_due': return `/purchasing/bills?search=${encodeURIComponent(n.data.number)}`;
      case 'leave_pending': return hasPermission('view-hr') ? '/hr/leaves?status=pending' : null;
      case 'follow_up_due': return n.data.opportunity_id ? `/crm/opportunities/${n.data.opportunity_id}` : `/crm/leads/${n.data.lead_id}`;
      case 'depreciation_due': return hasPermission('view-accounting') ? '/assets/depreciation' : null;
      case 'over_budget': return `/reports/budget?budget_id=${n.data.budget_id}`;
    }
  }

  function choose(n: AppNotification) {
    if (!n.read) markRead.mutate([n.key]);
    setOpen(false);
  }

  return (
    <div className="relative" onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}>
      <button
        onClick={() => setOpen(!open)}
        className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'relative')}
        aria-expanded={open}
        aria-label={unread.length ? t('Notifications: {count} unread', { count: formatNumber(unread.length) }) : t('Notifications')}
      >
        <Icon name="notifications" className="size-5" />
        {unread.length > 0 && (
          <span className="absolute -top-0.5 -end-0.5 min-w-4 rounded-full bg-red-600 px-1 text-center text-[10px] font-bold leading-4 text-white">
            {unread.length > 99 ? `${formatNumber(99)}+` : formatNumber(unread.length)}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute top-full end-0 z-50 mt-1 w-80 max-w-[calc(100vw-5rem)] rounded-lg border bg-popover text-popover-foreground shadow-lg">
            <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
              <h2 className="text-sm font-semibold">{t('Notifications')}</h2>
              {unread.length > 0 && (
                <Button size="sm" variant="ghost" onClick={() => markRead.mutate(unread.map((n) => n.key))}><Icon name="done_all" />{t('Mark all as read')}</Button>
              )}
            </div>
            <ul className="max-h-96 divide-y overflow-y-auto">
              {all.map((n) => {
                const { title, detail } = describe(n);
                const href = linkOf(n);
                const className = cn('block w-full px-3 py-2 text-start hover:bg-muted', n.read && 'opacity-60');
                const content = (
                  <>
                    <span className="flex items-center gap-1.5 text-sm font-medium">
                      {!n.read && <span className="h-2 w-2 shrink-0 rounded-full bg-red-600" />}{title}
                    </span>
                    <span className="block text-xs text-muted-foreground">{detail}</span>
                  </>
                );
                return (
                  <li key={n.key}>
                    {href ? <Link href={href} className={className} onClick={() => choose(n)}>{content}</Link>
                      : <button className={className} onClick={() => choose(n)}>{content}</button>}
                  </li>
                );
              })}
              {!all.length && <li className="px-3 py-8 text-center text-sm text-muted-foreground">{t('Nothing needs your attention.')}</li>}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
