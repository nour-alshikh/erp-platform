'use client';

import { useId } from 'react';
import Link from 'next/link';
import { ChevronRight, FileClock, HandCoins, Scale, TrendingUp, Wallet, type LucideIcon } from 'lucide-react';
import {
  useDashboardKpis,
  useRevenueTrend,
  useTopProducts,
  useTopCustomers,
  useDashboardLowStock,
  useRecentActivity,
} from '@/lib/hooks/useDashboard';
import { useAuth } from '@/lib/hooks/useAuth';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { intlLocale, t, term } from '@/lib/i18n';
import { PermissionGate } from '@/components/layout/PermissionGate';
import { formatCents, formatNumber } from '@/lib/utils/money';
import { formatMonth } from '@/lib/utils/dates';
import { cn } from '@/lib/utils';
import { buttonVariants } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  AreaChart,
  Area,
  Legend,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { Icon } from '@/components/ui/icon';

/** Short, for the axis of a chart: 12.5K */
const chartMoney = (cents: number) =>
  new Intl.NumberFormat(intlLocale(), { notation: 'compact', maximumFractionDigits: 1 }).format(cents / 100);

const chartTooltip = {
  contentStyle: { fontSize: 12, background: 'var(--popover)', borderColor: 'var(--border)', borderRadius: 8 },
  labelStyle: { color: 'var(--popover-foreground)' },
  itemStyle: { color: 'var(--popover-foreground)' },
  cursor: { fill: 'var(--muted)', stroke: 'var(--border)' },
};

const tones = {
  teal:   { tile: 'bg-chart-1',     wash: 'from-chart-1/10',     line: 'var(--chart-1)' },
  orange: { tile: 'bg-chart-2',     wash: 'from-chart-2/10',     line: 'var(--chart-2)' },
  blue:   { tile: 'bg-info',        wash: 'from-info/10',        line: 'var(--info)' },
  violet: { tile: 'bg-tertiary',    wash: 'from-tertiary/10',    line: 'var(--tertiary)' },
  red:    { tile: 'bg-destructive', wash: 'from-destructive/10', line: 'var(--destructive)' },
};

/** One figure, with the months before it as a small chart, or a link to its details. */
function KpiCard({ label, value, loading, icon: Icon, tone, history, link, className }: {
  label: string;
  value: number;
  loading: boolean;
  icon: LucideIcon;
  tone: keyof typeof tones;
  history?: number[];
  link?: { href: string; label: string };
  className?: string;
}) {
  const { tile, wash, line } = tones[tone];
  const fill = useId();

  return (
    <div className={cn('flex flex-col overflow-hidden rounded-xl border bg-card bg-linear-to-bl to-transparent to-60% rtl:bg-linear-to-br', wash, className)}>
      <div className="flex items-start justify-between gap-2 p-4 pb-0">
        <p className="pt-1 text-sm text-muted-foreground">{label}</p>
        <span className={cn('shrink-0 rounded-lg p-2 text-card', tile)}><Icon className="h-4 w-4" /></span>
      </div>
      {loading ? <Skeleton className="mx-4 mt-1 h-8 w-32" /> : <p className="px-4 text-2xl font-bold tabular-nums">{formatCents(value)}</p>}
      {history && (
        <div dir="ltr" aria-hidden className="mt-3 h-14">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={history.map((amount) => ({ amount }))} margin={{ top: 2, right: 0, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id={fill} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={line} stopOpacity={0.35} />
                  <stop offset="100%" stopColor={line} stopOpacity={0} />
                </linearGradient>
              </defs>
              <YAxis hide domain={['dataMin', 'dataMax']} />
              <Area type="monotone" dataKey="amount" baseValue="dataMin" stroke={line} strokeWidth={1.5} fill={`url(#${fill})`} dot={false} activeDot={false} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
      {link && (
        <Link href={link.href} className="mt-auto flex items-center gap-1 p-4 pt-3 text-sm font-medium text-brand hover:underline">
          {link.label}<ChevronRight className="h-4 w-4 rtl:rotate-180" />
        </Link>
      )}
    </div>
  );
}

/** A box of the dashboard. `href` is the screen with the whole list, for those who may open it. */
function Panel({ title, href, permission, children }: { title: string; href?: string; permission?: string; children: React.ReactNode }) {
  const { hasPermission } = usePermissions();

  return (
    <section className="rounded-xl border bg-card">
      <div className="flex min-h-14 items-center justify-between gap-2 border-b px-5 py-2">
        <h2 className="font-semibold">{title}</h2>
        {href && (!permission || hasPermission(permission)) && (
          <Link href={href} className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'shrink-0')}>
            {t('View all')}<Icon name="arrow_forward" />
          </Link>
        )}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

const statusVariant = (s: string): 'default' | 'secondary' | 'outline' | 'destructive' => {
  if (['paid', 'completed'].includes(s)) return 'default';
  if (['unpaid', 'voided'].includes(s))  return 'destructive';
  return 'secondary';
};

/** The figures come from the reports module, so people without it get a plain welcome instead. */
export default function DashboardPage() {
  const { user } = useAuth();
  if (!user) return null;

  return (
    <PermissionGate
      permission="view-reports"
      fallback={
        <div className="space-y-2">
          <h1 className="text-2xl font-bold">{t('Welcome, {name}', { name: user.name })}</h1>
          <p className="text-muted-foreground">{t('Choose a page from the menu to start.')}</p>
        </div>
      }
    >
      <DashboardFigures />
    </PermissionGate>
  );
}

function DashboardFigures() {
  const { data: kpis,      isLoading: kpisLoading }      = useDashboardKpis();
  const { data: trend,     isLoading: trendLoading }     = useRevenueTrend();
  const { data: products,  isLoading: productsLoading }  = useTopProducts();
  const { data: customers, isLoading: customersLoading } = useTopCustomers();
  const { data: lowStock,  isLoading: lowStockLoading }  = useDashboardLowStock();
  const { data: activity,  isLoading: activityLoading }  = useRecentActivity();

  const months: { month: string; revenue: number; expenses: number }[] = trend ?? [];
  const profit = kpis?.net_profit_mtd ?? 0;
  const maxCustomerRevenue = customers?.[0]?.revenue ?? 1;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t('Dashboard')}</h1>

      {/* ── KPI Cards ─────────────────────────────────────────────────── */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6 xl:grid-cols-5">
        <KpiCard label={t('Revenue MTD')} value={kpis?.revenue_mtd ?? 0} loading={kpisLoading} icon={TrendingUp} tone="teal"
          history={months.map((m) => m.revenue)} className="sm:col-span-2 xl:col-span-1" />
        <KpiCard label={t('Expenses MTD')} value={kpis?.expenses_mtd ?? 0} loading={kpisLoading} icon={Wallet} tone="orange"
          history={months.map((m) => m.expenses)} className="lg:col-span-2 xl:col-span-1" />
        <KpiCard label={t('Net Profit MTD')} value={profit} loading={kpisLoading} icon={Scale} tone={profit < 0 ? 'red' : 'violet'}
          history={months.map((m) => m.revenue - m.expenses)} className="lg:col-span-2 xl:col-span-1" />
        <KpiCard label={t('Outstanding AR')} value={kpis?.outstanding_ar ?? 0} loading={kpisLoading} icon={HandCoins} tone="teal"
          link={{ href: '/reports/ar-aging', label: t('AR Aging') }} className="lg:col-span-3 xl:col-span-1" />
        <KpiCard label={t('Outstanding AP')} value={kpis?.outstanding_ap ?? 0} loading={kpisLoading} icon={FileClock} tone="blue"
          link={{ href: '/reports/ap-aging', label: t('AP Aging') }} className="lg:col-span-3 xl:col-span-1" />
      </div>

      {/* ── Revenue Trend ─────────────────────────────────────────────── */}
      <Panel title={t('Revenue and Expenses — Last 12 Months')} href="/reports/income-statement">
        {trendLoading ? (
          <Skeleton className="h-52 w-full" />
        ) : (
          <div dir="ltr"><ResponsiveContainer width="100%" height={260}>
            <AreaChart data={months.map((m) => ({ ...m, month: formatMonth(m.month) }))} margin={{ top: 4, right: 28, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis stroke="var(--border)" dataKey="month" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
              <YAxis stroke="var(--border)" tickFormatter={chartMoney} tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} width={64} />
              <Tooltip {...chartTooltip} formatter={(v, name) => [formatCents(Number(v ?? 0)), name]} />
              <Legend itemSorter={null} iconType="square" iconSize={10} formatter={(name) => <span className="text-sm text-foreground">{name}</span>} />
              <Area type="monotone" dataKey="revenue" name={t('Revenue')} stroke="var(--chart-1)" fill="var(--chart-1)" fillOpacity={0.12} strokeWidth={2} activeDot={{ r: 5 }} />
              <Area type="monotone" dataKey="expenses" name={t('Expenses')} stroke="var(--chart-2)" fill="var(--chart-2)" fillOpacity={0.12} strokeWidth={2} activeDot={{ r: 5 }} />
            </AreaChart>
          </ResponsiveContainer></div>
        )}
      </Panel>

      {/* ── Top Products + Top Customers ──────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Top Products */}
        <Panel title={t('Top 5 Products by Revenue')} href="/reports/sales">
          {productsLoading ? (
            <Skeleton className="h-44 w-full" />
          ) : products?.length ? (
            <div dir="ltr"><ResponsiveContainer width="100%" height={180}>
              <BarChart
                data={products}
                layout="vertical"
                margin={{ top: 0, right: 16, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis stroke="var(--border)" type="number" tickFormatter={chartMoney} tick={{ fontSize: 10, fill: 'var(--muted-foreground)' }} />
                <YAxis
                  stroke="var(--border)"
                  type="category"
                  dataKey="product"
                  width={110}
                  tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                />
                <Tooltip
                  formatter={(v) => [formatCents(Number(v ?? 0)), t('Revenue')]}
                  {...chartTooltip}
                />
                <Bar dataKey="revenue" fill="var(--chart-1)" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer></div>
          ) : (
            <p className="text-sm text-muted-foreground py-10 text-center">{t('No sales data yet.')}</p>
          )}
        </Panel>

        {/* Top Customers */}
        <Panel title={t('Top 5 Customers by Revenue')} href="/sales/customers" permission="view-sales">
          {customersLoading ? (
            <Skeleton className="h-44 w-full" />
          ) : customers?.length ? (
            <div className="space-y-4 pt-1">
              {customers.map((c: any, i: number) => (
                <div key={i} className="flex items-center gap-3">
                  <span className="text-sm font-bold text-muted-foreground w-5 shrink-0">
                    {i + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-baseline mb-1">
                      <p className="text-sm font-medium truncate">{c.customer}</p>
                      <p className="text-sm font-semibold ms-2 shrink-0">{formatCents(c.revenue)}</p>
                    </div>
                    <div className="h-1.5 bg-muted rounded-full">
                      <div
                        className="h-1.5 bg-chart-1 rounded-full transition-all"
                        style={{
                          width: `${Math.round((c.revenue / maxCustomerRevenue) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground py-10 text-center">{t('No invoice data yet.')}</p>
          )}
        </Panel>
      </div>

      {/* ── Low Stock + Recent Activity ───────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Low Stock Alerts */}
        <Panel title={t('Low Stock Alerts')} href="/inventory/products" permission="view-inventory">
          {lowStockLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : lowStock?.length ? (
            <div className="divide-y">
              {lowStock.map((item: any, i: number) => (
                <div key={i} className="flex items-center justify-between gap-2 py-2 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium truncate"><bdi>{item.product_name}</bdi></p>
                    <p className="text-xs text-muted-foreground">{item.warehouse_name}</p>
                  </div>
                  <div className="text-end shrink-0">
                    <span className="text-destructive font-bold text-base">{formatNumber(item.qty)}</span>
                    <span className="text-muted-foreground text-xs"> {t('/ {reorderPoint} min', { reorderPoint: formatNumber(item.reorder_point) })}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-10 text-center">
              <p className="text-sm text-success font-medium">{t('All stock levels healthy')}</p>
            </div>
          )}
        </Panel>

        {/* Recent Transactions */}
        <Panel title={t('Recent Transactions')} href="/sales/invoices" permission="view-sales">
          {activityLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : activity?.length ? (
            <div className="divide-y">
              {activity.map((item: any, i: number) => (
                <div key={i} className="flex items-center gap-3 py-2 text-sm">
                  <div className="flex-1 min-w-0">
                    <p className="font-mono text-xs text-muted-foreground">{item.reference}</p>
                    <p className="font-medium truncate">{item.party}</p>
                  </div>
                  <div className="text-end shrink-0">
                    <p className="font-semibold">{formatCents(item.amount)}</p>
                    <Badge variant={statusVariant(item.status)} className="text-xs mt-0.5">
                      {term(item.status)}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground py-10 text-center">{t('No recent transactions.')}</p>
          )}
        </Panel>
      </div>
    </div>
  );
}
