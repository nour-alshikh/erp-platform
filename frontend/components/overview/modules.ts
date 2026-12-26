import type { IconName } from '@/components/ui/icon';
import type { Overview, OverviewModule, OverviewRow } from '@/lib/api/overview';
import { OPEN_STAGES } from '@/lib/api/crm';
import { msg, t, term } from '@/lib/i18n';
import { formatDate, monthName, today } from '@/lib/utils/dates';
import { formatCents, formatNumber } from '@/lib/utils/money';

type Link = { href?: string; /** Needed to open the link, not to see the figure. */ permission?: string };

export type FigureView = Link & {
  name: string;
  label: string;
  icon: IconName;
  /** Money unless it says otherwise. */
  as?: 'count' | 'percent';
  /** Red when it is more than nothing (`late`) or less than nothing (`loss`). */
  bad?: 'late' | 'loss';
  /** Comes with the same days of last month, as `x_before`. */
  compared?: true;
  note?: (figures: Overview['figures']) => string | null;
};
export type TaskView = Link & { label: string; icon: IconName };
export type ListView = Link & {
  name: string;
  title: string;
  empty: string;
  /** `share` draws the value of each line as a part of the largest. */
  share?: boolean;
  row: (row: OverviewRow) => { title: string; note?: string; value: string; href?: string; late?: boolean };
  /** Needed to open the lines. */
  open?: string;
};
export type ModuleView = {
  actions: { label: string; icon: IconName; href: string; permission: string }[];
  figures: FigureView[];
  tasks: Record<string, TaskView>;
  trend: { title: string; as?: 'count'; series: { key: string; label: string; color: string }[] };
  lists: [ListView, ListView];
};

const open = OPEN_STAGES.join();
const monthStart = () => `${today().slice(0, 8)}01`;
const yesterday = () => {
  const [year, month, day] = today().split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day - 1));
  return date.toISOString().slice(0, 10);
};
const money = (row: OverviewRow) => formatCents(row.value ?? 0);

/**
 * What the first page of each module shows. A function, because the links have today's date in them.
 * The names are the ones of OverviewService; a task that is not here is not shown.
 */
export const moduleViews: Record<OverviewModule, () => ModuleView> = {
  sales: () => ({
    actions: [{ label: msg('New Quotation'), icon: 'request_quote', href: '/sales/quotations/new', permission: 'create-sales' }],
    figures: [
      { name: 'sales', label: msg('Sales This Month'), icon: 'trending_up', compared: true, href: `/sales/invoices?date_from=${monthStart()}` },
      { name: 'collected', label: msg('Collected From Customers This Month'), icon: 'payments', compared: true, href: '/accounting/receipts', permission: 'view-accounting' },
      { name: 'receivable', label: msg('Customers Owe You'), icon: 'account_balance_wallet', href: '/sales/invoices?status=unpaid,partial' },
      { name: 'overdue', label: msg('Overdue'), icon: 'event_busy', bad: 'late', href: '/sales/invoices?overdue=1' },
    ],
    tasks: {
      invoices_overdue: { label: msg('Overdue invoices'), icon: 'event_busy', href: '/sales/invoices?overdue=1' },
      orders_to_invoice: { label: msg('Sales orders without an invoice'), icon: 'shopping_cart_checkout', href: '/sales/orders?status=confirmed' },
      invoices_draft: { label: msg('Draft invoices to confirm'), icon: 'receipt_long', href: '/sales/invoices?status=draft' },
      quotations_draft: { label: msg('Quotations not turned into orders'), icon: 'request_quote', href: '/sales/quotations?status=draft' },
    },
    trend: { title: msg('Sales — Last 12 Months'), series: [{ key: 'sales', label: msg('Sales'), color: 'var(--module)' }] },
    lists: [
      {
        name: 'customers', title: msg('Top Customers — Last 12 Months'), empty: msg('No sales data yet.'), share: true, href: '/sales/customers',
        row: (row) => ({ title: row.name ?? t('Cash customers (POS)'), value: money(row), href: row.id ? `/sales/customers/${row.id}/statement` : undefined }),
      },
      {
        name: 'products', title: msg('Top Products — Last 12 Months'), empty: msg('No sales data yet.'), share: true, href: '/inventory/products', permission: 'view-inventory',
        open: 'view-inventory', row: (row) => ({ title: row.name ?? '—', value: money(row), href: `/inventory/products/${row.id}` }),
      },
    ],
  }),

  purchasing: () => ({
    actions: [{ label: msg('New Purchase Order'), icon: 'add_shopping_cart', href: '/purchasing/purchase-orders/new', permission: 'create-purchasing' }],
    figures: [
      { name: 'purchases', label: msg('Purchases This Month'), icon: 'shopping_cart', compared: true, href: `/purchasing/bills?date_from=${monthStart()}` },
      { name: 'paid', label: msg('Paid to Vendors This Month'), icon: 'payments', compared: true, href: '/accounting/payments', permission: 'view-accounting' },
      { name: 'payable', label: msg('You Owe Vendors'), icon: 'account_balance_wallet', href: '/purchasing/bills?status=unpaid,partial' },
      { name: 'overdue', label: msg('Overdue'), icon: 'event_busy', bad: 'late', href: '/purchasing/bills?overdue=1' },
    ],
    tasks: {
      bills_due: { label: msg('Bills late or due within 7 days'), icon: 'event_busy', href: '/purchasing/bills?due_within=7' },
      purchase_orders_draft: { label: msg('Purchase orders not sent yet'), icon: 'send', href: '/purchasing/purchase-orders?status=draft' },
      goods_to_receive: { label: msg('Orders waiting for their goods'), icon: 'hourglass_empty', href: '/purchasing/purchase-orders?status=sent,partially_received' },
      grn_draft: { label: msg('Received goods to confirm'), icon: 'move_to_inbox', href: '/purchasing/grn?status=draft' },
    },
    trend: { title: msg('Purchases — Last 12 Months'), series: [{ key: 'purchases', label: msg('Purchases'), color: 'var(--module)' }] },
    lists: [
      {
        name: 'vendors', title: msg('Top Vendors — Last 12 Months'), empty: msg('No purchases yet.'), share: true, href: '/purchasing/vendors',
        row: (row) => ({ title: row.name ?? '—', value: money(row), href: `/purchasing/vendors/${row.id}/statement` }),
      },
      {
        name: 'bills', title: msg('Bills to Pay First'), empty: msg('No bills to pay.'), href: '/purchasing/bills?status=unpaid,partial',
        row: (row) => ({
          title: row.name ?? '—', note: t('{number} · due {date}', { number: row.number, date: formatDate(row.date) }), value: money(row),
          late: !!row.date && row.date < today(), href: `/purchasing/bills?search=${encodeURIComponent(row.number ?? '')}`,
        }),
      },
    ],
  }),

  inventory: () => ({
    actions: [{ label: msg('Stock Movements'), icon: 'swap_horiz', href: '/inventory/stock', permission: 'manage-stock' }],
    figures: [
      { name: 'stock_value', label: msg('Value of the Stock'), icon: 'inventory_2', href: '/inventory/products' },
      { name: 'products', label: msg('Products'), icon: 'category', as: 'count', href: '/inventory/products' },
      { name: 'came_in', label: msg('Came In This Month'), icon: 'move_to_inbox', href: `/inventory/stock?type=in&date_from=${monthStart()}`, permission: 'manage-stock' },
      { name: 'went_out', label: msg('Went Out This Month'), icon: 'outbox', href: `/inventory/stock?type=out&date_from=${monthStart()}`, permission: 'manage-stock' },
    ],
    tasks: {
      low_stock: { label: msg('Products at or under their reorder point'), icon: 'trending_down', href: '/inventory/products?stock=low' },
      out_of_stock: { label: msg('Products with nothing left'), icon: 'remove_shopping_cart', href: '/inventory/products?stock=out' },
      manufacturing_planned: { label: msg('Manufacturing orders to finish'), icon: 'precision_manufacturing', href: '/manufacturing/orders?status=planned' },
    },
    trend: {
      title: msg('Goods In and Out — Last 12 Months'),
      series: [{ key: 'came_in', label: msg('Came in'), color: 'var(--chart-1)' }, { key: 'went_out', label: msg('Went out'), color: 'var(--chart-2)' }],
    },
    lists: [
      {
        name: 'low_stock', title: msg('Low Stock Alerts'), empty: msg('All stock levels healthy'), href: '/inventory/products?stock=low',
        row: (row) => ({
          title: row.name ?? '—', note: row.warehouse, late: true, href: `/inventory/products/${row.id}`,
          value: t('{qty} of {min} at least', { qty: formatNumber(row.value ?? 0), min: formatNumber(row.reorder_point ?? 0) }),
        }),
      },
      {
        name: 'most_stock', title: msg('Where the Money Is in the Stock'), empty: msg('Nothing in stock yet.'), share: true, href: '/inventory/products',
        row: (row) => ({ title: row.name ?? '—', value: money(row), href: `/inventory/products/${row.id}` }),
      },
    ],
  }),

  accounting: () => ({
    actions: [
      { label: msg('New Receipt'), icon: 'move_to_inbox', href: '/accounting/receipts/new', permission: 'manage-journals' },
      { label: msg('New Payment'), icon: 'payments', href: '/accounting/payments/new', permission: 'manage-journals' },
    ],
    figures: [
      { name: 'cash', label: msg('Cash and Banks'), icon: 'account_balance_wallet', bad: 'loss', href: '/accounting/bank-accounts' },
      { name: 'revenue', label: msg('Revenue MTD'), icon: 'trending_up', href: '/reports/income-statement', permission: 'view-reports' },
      { name: 'expenses', label: msg('Expenses MTD'), icon: 'trending_down', href: '/reports/income-statement', permission: 'view-reports' },
      { name: 'profit', label: msg('Net Profit MTD'), icon: 'balance', bad: 'loss', href: '/reports/income-statement', permission: 'view-reports' },
    ],
    tasks: {
      journal_draft: { label: msg('Draft journal entries to post'), icon: 'edit_note', href: '/accounting/journal-entries?status=draft' },
      bank_unmatched: { label: msg('Bank statement lines to match'), icon: 'compare_arrows', href: '/accounting/bank-accounts' },
      depreciation_due: { label: msg('Months of depreciation to record'), icon: 'schedule', href: '/assets/depreciation' },
      over_budget: { label: msg('Accounts over their budget'), icon: 'warning', href: '/reports/budget', permission: 'view-reports' },
    },
    trend: {
      title: msg('Revenue and Expenses — Last 12 Months'),
      series: [{ key: 'revenue', label: msg('Revenue'), color: 'var(--chart-1)' }, { key: 'expenses', label: msg('Expenses'), color: 'var(--chart-2)' }],
    },
    lists: [
      {
        name: 'cash', title: msg('Cash and Banks'), empty: msg('No cash or bank accounts yet.'), href: '/accounting/bank-accounts',
        row: (row) => ({ title: row.name ?? '—', value: money(row), late: (row.value ?? 0) < 0, href: `/accounting/ledger?account_id=${row.id}` }),
      },
      {
        name: 'over_budget', title: msg('Over Budget This Year'), empty: msg('No account is over its budget.'), href: '/budgets',
        row: (row) => ({ title: row.name ?? '—', note: row.branch ?? undefined, value: money(row), late: true, href: `/budgets/${row.id}` }),
      },
    ],
  }),

  hr: () => ({
    actions: [{ label: msg('Attendance'), icon: 'how_to_reg', href: '/hr/attendance', permission: 'create-hr' }],
    figures: [
      { name: 'employees', label: msg('Active Employees'), icon: 'groups', as: 'count', href: '/hr/employees?status=active' },
      { name: 'present', label: msg('Present Today'), icon: 'how_to_reg', as: 'count', href: '/hr/attendance' },
      { name: 'on_leave', label: msg('On Leave Today'), icon: 'event', as: 'count', href: '/hr/leaves?status=approved' },
      {
        name: 'payroll', label: msg('Last Net Salaries'), icon: 'payments', href: '/hr/payroll',
        note: ({ payroll_month: month }) => {
          if (typeof month !== 'string') return null;
          const [year, number] = month.split('-').map(Number);
          return monthName({ year, month: number });
        },
      },
    ],
    tasks: {
      leaves_pending: { label: msg('Leave requests to answer'), icon: 'event', href: '/hr/leaves?status=pending' },
      unrecorded: { label: msg('Employees without attendance today'), icon: 'person_off', href: '/hr/attendance' },
      payroll_draft: { label: msg('Draft payrolls to approve'), icon: 'payments', href: '/hr/payroll?status=draft' },
    },
    trend: {
      title: msg('Attendance — Last 14 Days'), as: 'count',
      series: [
        { key: 'present', label: msg('Present'), color: 'var(--chart-1)' }, { key: 'absent', label: msg('Absent'), color: 'var(--chart-2)' },
        { key: 'on_leave', label: msg('On leave'), color: 'var(--chart-3)' },
      ],
    },
    lists: [
      {
        name: 'departments', title: msg('Employees by Department'), empty: msg('No employees yet.'), share: true, href: '/hr/departments',
        row: (row) => ({
          title: row.name ?? t('No department'), value: formatNumber(row.value ?? 0), href: row.id ? `/hr/employees?status=active&department_id=${row.id}` : undefined,
        }),
      },
      {
        name: 'leaves', title: msg('Leaves Now and Next'), empty: msg('No leaves coming up.'), href: '/hr/leaves?status=approved',
        row: (row) => ({
          title: row.name ?? '—', note: [row.type, `${formatDate(row.date)} – ${formatDate(row.until)}`].filter(Boolean).join(' · '),
          value: row.value === 1 ? t('One day') : t('{n} days', { n: formatNumber(row.value ?? 0) }),
        }),
      },
    ],
  }),

  crm: () => ({
    actions: [{ label: msg('Follow-ups'), icon: 'call', href: '/crm/follow-ups', permission: 'view-sales' }],
    figures: [
      { name: 'open', label: msg('Open Opportunities'), icon: 'handshake', href: `/crm/opportunities?stage=${open}` },
      { name: 'won', label: msg('Won This Month'), icon: 'emoji_events', compared: true, href: '/crm/opportunities?stage=won' },
      { name: 'win_rate', label: msg('Win Rate'), icon: 'percent', as: 'percent', note: () => t('Of those closed in the last 12 months') },
      { name: 'leads', label: msg('New Leads This Month'), icon: 'person_add', compared: true, as: 'count', href: '/crm/leads' },
    ],
    tasks: {
      follow_ups_due: { label: msg('Follow-ups for today, and late ones'), icon: 'call', href: '/crm/follow-ups?when=due&assigned_to=all' },
      opportunities_late: { label: msg('Open opportunities past their expected date'), icon: 'event_busy', href: `/crm/opportunities?stage=${open}&date_to=${yesterday()}` },
      leads_new: { label: msg('Leads nobody contacted yet'), icon: 'person_add', href: '/crm/leads?status=new' },
    },
    trend: {
      title: msg('Won and Lost — Last 12 Months'),
      series: [{ key: 'won', label: msg('Won'), color: 'var(--chart-1)' }, { key: 'lost', label: msg('Lost'), color: 'var(--chart-2)' }],
    },
    lists: [
      {
        name: 'stages', title: msg('Open Opportunities by Stage'), empty: msg('No opportunities yet.'), share: true, href: '/crm/opportunities',
        row: (row) => ({ title: `${term(row.name)} (${formatNumber(row.count ?? 0)})`, value: money(row), href: `/crm/opportunities?stage=${row.id}` }),
      },
      {
        name: 'follow_ups', title: msg('Next Follow-ups'), empty: msg('No follow-ups planned.'), href: '/crm/follow-ups?assigned_to=all',
        row: (row) => ({
          title: row.name ?? '—', note: term(row.type), value: formatDate(row.date), late: !!row.date && row.date < today(),
          href: row.opportunity_id ? `/crm/opportunities/${row.opportunity_id}` : `/crm/leads/${row.lead_id}`,
        }),
      },
    ],
  }),
};
