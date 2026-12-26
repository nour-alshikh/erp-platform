'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Popover } from '@base-ui/react/popover';

import type { AppNotification } from '@/lib/api/notifications';
import { useMarkRead, useNotifications } from '@/lib/hooks/useNotifications';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { useIsPhone } from '@/lib/hooks/usePreference';
import { t, term } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { formatCents, formatNumber } from '@/lib/utils/money';
import { cn } from '@/lib/utils';
import { monthOf } from '@/components/assets/DepreciationDue';
import { Button } from '@/components/ui/button';
import { Choice } from '@/components/ui/choice';
import { Icon, type IconName } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import { popupStyles } from '@/components/ui/select';
import { Sheet } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';

const tones = {
  late: 'bg-destructive/10 text-destructive',
  soon: 'bg-warning/10 text-warning',
  news: 'bg-info/10 text-info',
};

function describe(n: AppNotification): { title: string; detail: string; icon: IconName; tone: keyof typeof tones } {
  switch (n.type) {
    case 'low_stock':
      return {
        icon: 'inventory', tone: 'soon',
        title: t('Low stock: {product}', { product: n.data.product_name }),
        detail: t('{qty} left in {warehouse}. Reorder at {point}.', {
          qty: formatNumber(n.data.qty), warehouse: n.data.warehouse_name, point: formatNumber(n.data.reorder_point),
        }),
      };
    case 'invoice_overdue':
      return {
        icon: 'receipt_long', tone: 'late',
        title: t('Overdue invoice {number}', { number: n.data.number }),
        detail: t('{party} owes {amount} since {date}', { party: n.data.party, amount: formatCents(n.data.amount, n.data.currency), date: formatDate(n.data.due_date) }),
      };
    case 'bill_due':
      return {
        icon: 'request_quote', tone: n.data.days < 0 ? 'late' : 'soon',
        title: n.data.days < 0 ? t('Overdue vendor bill {number}', { number: n.data.number }) : t('Vendor bill {number} is due soon', { number: n.data.number }),
        detail: t('{amount} to {party}, due {date}', { party: n.data.party, amount: formatCents(n.data.amount, n.data.currency), date: formatDate(n.data.due_date) }),
      };
    case 'leave_pending':
      return {
        icon: 'event_busy', tone: 'news',
        title: t('Leave request from {employee}', { employee: n.data.employee }),
        detail: t('{type}: {from} to {to}', { type: n.data.type, from: formatDate(n.data.from), to: formatDate(n.data.to) }),
      };
    case 'follow_up_due':
      return {
        icon: 'event', tone: 'news',
        title: t('{type} with {party}', { type: term(n.data.type), party: n.data.party }),
        detail: [formatDate(n.data.due_on), n.data.notes].filter(Boolean).join(' · '),
      };
    case 'depreciation_due':
      return {
        icon: 'trending_down', tone: 'soon',
        title: t('Depreciation of {month} is not recorded', { month: monthOf(n.data.month) }),
        detail: t('{amount} for the fixed assets', { amount: formatCents(n.data.amount) }),
      };
    case 'over_budget':
      return {
        icon: 'pie_chart', tone: 'late',
        title: t('Over budget: {account}', { account: n.data.branch ? `${n.data.account} · ${n.data.branch}` : n.data.account }),
        detail: t('Spent {actual} this year. The budget until the end of this month is {budget}.', { actual: formatCents(n.data.actual), budget: formatCents(n.data.budget) }),
      };
  }
}

/** Alerts about stock, invoices, bills, leaves, follow-ups, depreciation and budgets. Each opens the record it is about. */
export function NotificationBell() {
  const { data } = useNotifications();
  const phone = useIsPhone();
  const [open, setOpen] = useState(false);
  const unread = (data ?? []).filter((n) => !n.read).length;

  // The bell swings when there is more to read than before.
  const [last, setLast] = useState({ unread: 0, rings: 0 });
  if (unread !== last.unread) setLast({ unread, rings: last.rings + (unread > last.unread ? 1 : 0) });

  const title = t('Notifications');
  const list = <NotificationList onLeave={() => setOpen(false)} />;

  return (
    <>
      <Popover.Root open={open && !phone} onOpenChange={setOpen}>
        <Popover.Trigger
          render={<Button type="button" variant="ghost" size="icon" className="relative" />}
          title={title} aria-label={unread ? t('Notifications: {count} unread', { count: formatNumber(unread) }) : title}
        >
          <span key={last.rings} className={cn('flex', last.rings > 0 && 'bell-ring')}><Icon name="notifications" className="size-5" /></span>
          {unread > 0 && (
            <span key={unread} className="absolute -end-0.5 -top-0.5 min-w-4.5 rounded-full border-2 border-sidebar bg-destructive px-1 text-center text-[10px] leading-3.5 font-bold text-destructive-foreground transition-[scale] duration-200 ease-in-out motion-reduce:transition-none starting:scale-0">
              {unread > 99 ? `${formatNumber(99)}+` : formatNumber(unread)}
            </span>
          )}
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner sideOffset={6} align="end" collisionPadding={8} className="z-40 print:hidden">
            <Popover.Popup data-slot="notifications" className={cn(popupStyles, 'flex max-h-[min(var(--available-height),34rem)] w-96 origin-(--transform-origin) flex-col p-0')}>
              <Popover.Title className="px-4 pt-3 font-semibold">{title}</Popover.Title>
              {list}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
      <Sheet open={open && phone} onOpenChange={setOpen} title={title} flush>{list}</Sheet>
    </>
  );
}

function NotificationList({ onLeave }: { onLeave: () => void }) {
  const { data, isError, refetch, isFetching } = useNotifications();
  const { hasPermission } = usePermissions();
  const markRead = useMarkRead();
  const [show, setShow] = useState<'all' | 'unread'>('all');
  const all = data ?? [];
  const unread = all.filter((n) => !n.read);
  const shown = show === 'unread' ? unread : all;

  /** Null when the user is told about something they cannot open. */
  function linkOf(n: AppNotification): string | null {
    switch (n.type) {
      case 'low_stock': return hasPermission('view-inventory') ? `/inventory/products?search=${encodeURIComponent(n.data.product_name)}` : null;
      case 'invoice_overdue': return hasPermission('view-sales') ? `/sales/invoices?search=${encodeURIComponent(n.data.number)}` : '/reports/ar-aging';
      case 'bill_due': return `/purchasing/bills?search=${encodeURIComponent(n.data.number)}`;
      case 'leave_pending': return hasPermission('view-hr') ? '/hr/leaves?status=pending' : null;
      case 'follow_up_due': return `${n.data.opportunity_id ? `/crm/opportunities/${n.data.opportunity_id}` : `/crm/leads/${n.data.lead_id}`}?tab=follow-ups`;
      case 'depreciation_due': return hasPermission('view-accounting') ? '/assets/depreciation' : null;
      case 'over_budget': return `/reports/budget?budget_id=${n.data.budget_id}`;
    }
  }

  if (!data) {
    return isError ? (
      <div className="flex flex-col items-center gap-3 px-4 py-10 text-center text-sm text-muted-foreground">
        <p>{t('Could not load the notifications.')}</p>
        <Button size="sm" variant="outline" loading={isFetching} onClick={() => refetch()}><Icon name="sync" />{t('Try again')}</Button>
      </div>
    ) : (
      <div role="status" className="space-y-4 p-4">
        <span className="sr-only">{t('Loading…')}</span>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex gap-3"><Skeleton className="size-9 rounded-lg" /><div className="flex-1 space-y-2 py-0.5"><Skeleton className="h-4 w-3/5" /><Skeleton className="h-3 w-4/5" /></div></div>
        ))}
      </div>
    );
  }

  return (
    <>
      {all.length > 0 && (
        <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
          <Choice
            label={t('Notifications')} value={show} onChange={setShow} className="h-9"
            options={[{ value: 'all', label: t('All') }, { value: 'unread', label: t('Unread') }]}
          />
          {unread.length > 0 && (
            <Button size="sm" variant="ghost" onClick={() => markRead.mutate(unread.map((n) => n.key))}><Icon name="done_all" />{t('Mark all as read')}</Button>
          )}
        </div>
      )}
      <ul className="min-h-0 flex-1 divide-y overflow-y-auto overscroll-contain">
        {shown.map((n) => {
          const { title, detail, icon, tone } = describe(n);
          const href = linkOf(n);
          const read = () => { if (!n.read) markRead.mutate([n.key]); };
          const className = 'flex min-w-0 flex-1 gap-3 py-3 ps-4 text-start outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset';
          const content = (
            <>
              <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg [&>svg]:size-5', tones[tone])}><Icon name={icon} /></span>
              <span className="min-w-0 flex-1">
                <span className={cn('block text-sm break-words', n.read ? 'text-muted-foreground' : 'font-semibold')}>{title}</span>
                <span className="block text-xs break-words text-muted-foreground">{detail}</span>
              </span>
            </>
          );
          return (
            <li key={n.key} className={cn('flex items-center gap-1 pe-2 transition-colors duration-200 hover:bg-muted', !n.read && 'bg-accent/40')}>
              {href
                ? <Link href={href} className={className} onClick={() => { read(); onLeave(); }}>{content}</Link>
                : <div className={className}>{content}</div>}
              {n.read ? <span className="size-8 shrink-0" /> : <IconButton icon="check" label={t('Mark as read')} onClick={read} />}
            </li>
          );
        })}
      </ul>
      {!shown.length && (
        <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-sm text-muted-foreground [&>svg]:size-8">
          <Icon name="task_alt" />{all.length ? t('You have read everything.') : t('Nothing needs your attention.')}
        </div>
      )}
    </>
  );
}
