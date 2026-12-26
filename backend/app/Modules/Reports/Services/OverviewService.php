<?php

namespace App\Modules\Reports\Services;

use App\Base\BaseService;
use App\Helpers\BuiltinText;
use App\Models\User;
use App\Modules\Accounting\Models\Account;
use App\Modules\Assets\Services\DepreciationService;
use App\Modules\Budgets\Services\BudgetReportService;
use App\Modules\CRM\Models\Opportunity;
use App\Modules\Inventory\Repositories\Interfaces\ProductRepositoryInterface;
use App\Modules\Inventory\Repositories\Interfaces\StockLayerRepositoryInterface;
use App\Modules\Purchasing\Models\VendorBill;
use App\Modules\Reports\Repositories\OverviewRepository;
use App\Modules\Reports\Repositories\SalesReportRepository;
use App\Modules\Sales\Models\Invoice;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * The first page of each module. Every module answers in the same shape:
 * `figures` name => value (`x_before` is x of last month up to the same day), `tasks` name => how many wait,
 * `trend` one row per month or day, and `lists` name => rows of id, name and value.
 */
class OverviewService extends BaseService
{
    /** Module => the permission that opens it. */
    public const MODULES = [
        'sales'      => 'view-sales',
        'purchasing' => 'view-purchasing',
        'inventory'  => 'view-inventory',
        'accounting' => 'view-accounting',
        'hr'         => 'view-hr',
        'crm'        => 'view-sales',
    ];

    private const LIST = 5;

    private const BILL_DUE_DAYS = 7;

    private const ATTENDANCE_DAYS = 14;

    public function __construct(
        private readonly OverviewRepository $overview,
        private readonly SalesReportRepository $sales,
        private readonly StockLayerRepositoryInterface $stock,
        private readonly ProductRepositoryInterface $products,
        private readonly DashboardService $dashboard,
        private readonly DepreciationService $depreciation,
        private readonly BudgetReportService $budgets,
    ) {}

    public function of(string $module, User $user): array
    {
        return match ($module) {
            'sales'      => $this->sales($user->company_id),
            'purchasing' => $this->purchasing(),
            'inventory'  => $this->inventory(),
            'accounting' => $this->accounting($user->company_id),
            'hr'         => $this->hr($user->can('manage-payroll')),
            'crm'        => $this->crm(),
        };
    }

    private function sales(int $companyId): array
    {
        [$from, $to] = $this->year();
        $net         = fn (object $row) => (int) $row->sales - (int) $row->returns;
        $top         = fn (string $group) => $this->sales->grouped($companyId, $from, $to, $group)
            ->map(fn ($row) => ['id' => $row->id, 'name' => $row->name, 'value' => $net($row)])
            ->filter(fn (array $row) => $row['value'] > 0)->take(self::LIST)->values()->all();
        $months            = $this->sales->grouped($companyId, $from, $to, 'month')->keyBy('name');
        [, $receivable]    = $this->overview->unpaid(Invoice::class);
        [$late, $overdue]  = $this->overview->unpaid(Invoice::class, now()->subDay()->toDateString());

        return [
            'figures' => $this->compared('sales', fn ($from, $to) => $net($this->sales->total($companyId, $from, $to)))
                + $this->compared('collected', fn ($from, $to) => $this->overview->settled('customer', $from, $to))
                + ['receivable' => $receivable, 'overdue' => $overdue],
            'tasks' => ['invoices_overdue' => $late] + $this->waiting('orders_to_invoice', 'invoices_draft', 'quotations_draft'),
            'trend' => $this->months(fn (string $month) => ['sales' => isset($months[$month]) ? $net($months[$month]) : 0]),
            'lists' => ['customers' => $top('customer'), 'products' => $top('product')],
        ];
    }

    private function purchasing(): array
    {
        [$from, $to]      = $this->year();
        $months           = $this->overview->purchases($from, $to, 'month');
        $vendors          = $this->overview->purchases($from, $to, 'vendor')->filter(fn (int $amount) => $amount > 0)->sortDesc()->take(self::LIST);
        $names            = $this->overview->vendorNames($vendors->keys());
        [, $payable]      = $this->overview->unpaid(VendorBill::class);
        [, $overdue]      = $this->overview->unpaid(VendorBill::class, now()->subDay()->toDateString());
        [$due]            = $this->overview->unpaid(VendorBill::class, now()->addDays(self::BILL_DUE_DAYS)->toDateString());

        return [
            'figures' => $this->compared('purchases', fn ($from, $to) => $this->overview->purchases($from, $to, 'month')->sum())
                + $this->compared('paid', fn ($from, $to) => $this->overview->settled('vendor', $from, $to))
                + ['payable' => $payable, 'overdue' => $overdue],
            'tasks' => ['bills_due' => $due]
                + $this->waiting('purchase_orders_draft') + ['goods_to_receive' => $this->overview->goodsToReceive()] + $this->waiting('grn_draft'),
            'trend' => $this->months(fn (string $month) => ['purchases' => $months[$month] ?? 0]),
            'lists' => [
                'vendors' => $vendors->map(fn (int $amount, int $id) => ['id' => $id, 'name' => $names[$id] ?? null, 'value' => $amount])->values()->all(),
                'bills'   => $this->overview->nextBills(self::LIST)->map(fn ($bill) => [
                    'id' => $bill->id, 'name' => $bill->vendor?->name, 'number' => $bill->bill_number, 'date' => $bill->due_date->toDateString(),
                    'value' => $bill->base_total - $bill->base_settled,
                ])->all(),
            ],
        ];
    }

    private function inventory(): array
    {
        $months = $this->overview->movements(...$this->year());
        $products = fn (string $stock) => $this->products->list(['stock' => $stock])->total();
        $month  = $months[now()->format('Y-m')] ?? null;

        return [
            'figures' => [
                'stock_value' => $this->overview->stockValue(),
                'products'    => $this->overview->products(),
                'came_in'     => (int) $month?->came_in,
                'went_out'    => (int) $month?->went_out,
            ],
            'tasks' => ['low_stock' => $products('low'), 'out_of_stock' => $products('out')] + $this->waiting('manufacturing_planned'),
            'trend' => $this->months(fn (string $m) => ['came_in' => (int) ($months[$m]->came_in ?? 0), 'went_out' => (int) ($months[$m]->went_out ?? 0)]),
            'lists' => [
                'low_stock' => $this->stock->lowStock(self::LIST)->map(fn ($row) => [
                    'id' => $row->product_id, 'name' => $row->product_name, 'warehouse' => $row->warehouse_name,
                    'value' => (int) $row->qty, 'reorder_point' => (int) $row->reorder_point,
                ])->values()->all(),
                'most_stock' => $this->overview->mostStock(self::LIST)
                    ->map(fn ($row) => ['id' => $row->product_id, 'name' => $row->product->name, 'value' => (int) $row->value])->all(),
            ],
        ];
    }

    private function accounting(int $companyId): array
    {
        $kpis  = $this->dashboard->kpis($companyId);
        $cash  = $this->overview->cashAccounts();
        $spent = $this->budgets->overspent($companyId);

        return [
            'figures' => [
                'cash'     => $cash->sum('balance'),
                'revenue'  => $kpis['revenue_mtd'],
                'expenses' => $kpis['expenses_mtd'],
                'profit'   => $kpis['net_profit_mtd'],
            ],
            'tasks' => $this->waiting('journal_draft') + [
                'bank_unmatched'   => $this->overview->unmatchedBankLines(),
                'depreciation_due' => count($this->depreciation->due()),
                'over_budget'      => $spent->count(),
            ],
            'trend' => array_map(
                fn (array $row) => ['date' => $row['month'], 'revenue' => $row['revenue'], 'expenses' => $row['expenses']],
                $this->dashboard->revenueTrend($companyId),
            ),
            'lists' => [
                'cash' => $cash->take(self::LIST)->map(fn (Account $account) => [
                    'id' => $account->id, 'name' => BuiltinText::translate($account->name), 'value' => $account->balance,
                ])->values()->all(),
                'over_budget' => $spent->sortByDesc(fn (array $row) => $row['actual'] - $row['budget'])->take(self::LIST)->map(fn (array $row) => [
                    'id' => $row['budget_id'], 'name' => $row['account'], 'branch' => $row['branch'], 'value' => $row['actual'] - $row['budget'],
                ])->values()->all(),
            ],
        ];
    }

    /** What the salaries came to is only for those who may open the payroll. */
    private function hr(bool $payroll): array
    {
        $from    = now()->subDays(self::ATTENDANCE_DAYS - 1);
        $days    = $this->overview->attendance($from->toDateString(), now()->toDateString());
        $on      = fn (Carbon $date) => [
            'present'  => (int) ($days[$date->toDateString()]->present ?? 0),
            'absent'   => (int) ($days[$date->toDateString()]->absent ?? 0),
            'on_leave' => (int) ($days[$date->toDateString()]->on_leave ?? 0),
        ];
        $last = $payroll ? $this->overview->lastPayroll() : null;

        return [
            'figures' => [
                'employees' => $this->overview->employees(),
                'present'   => $on(now())['present'],
                'on_leave'  => $this->overview->onLeaveToday(),
            ] + ($last ? ['payroll' => $last->earnings - $last->deductions, 'payroll_month' => sprintf('%d-%02d', $last->year, $last->month)] : []),
            'tasks' => $this->waiting('leaves_pending') + ['unrecorded' => $this->overview->unrecordedToday()] + ($payroll ? $this->waiting('payroll_draft') : []),
            'trend' => collect(range(0, self::ATTENDANCE_DAYS - 1))->map(fn (int $i) => $from->copy()->addDays($i))
                ->map(fn (Carbon $date) => ['date' => $date->toDateString()] + $on($date))->all(),
            'lists' => [
                'departments' => $this->overview->departments()->take(self::LIST)
                    ->map(fn ($row) => ['id' => $row->department_id, 'name' => $row->department?->name, 'value' => (int) $row->people])->all(),
                'leaves' => $this->overview->nextLeaves(self::LIST)->map(fn ($leave) => [
                    'id' => $leave->id, 'name' => $leave->employee?->name, 'type' => $leave->leaveType?->name,
                    'date' => $leave->from_date->toDateString(), 'until' => $leave->to_date->toDateString(),
                    'value' => (int) $leave->from_date->diffInDays($leave->to_date) + 1,
                ])->all(),
            ],
        ];
    }

    private function crm(): array
    {
        $year   = $this->year();
        $months = $this->overview->closed(...$year);
        $all    = $this->overview->closed(...[...$year, false])->first();
        $stages = $this->overview->openStages();

        return [
            'figures' => ['open' => (int) $stages->sum('amount')]
                + $this->compared('won', fn ($from, $to) => (int) $this->overview->closed($from, $to, false)->first()?->won)
                + ['win_rate' => $all ? (int) round($all->won_count * 100 / $all->closed_count) : null]
                + $this->compared('leads', fn ($from, $to) => $this->overview->newLeads($from, $to)),
            'tasks' => ['follow_ups_due' => $this->overview->followUpsDue(), 'opportunities_late' => $this->overview->lateOpportunities()] + $this->waiting('leads_new'),
            'trend' => $this->months(fn (string $m) => ['won' => (int) ($months[$m]->won ?? 0), 'lost' => (int) ($months[$m]->lost ?? 0)]),
            'lists' => [
                'stages' => array_map(fn (string $stage) => [
                    'id' => $stage, 'name' => $stage, 'count' => (int) ($stages[$stage]->deals ?? 0), 'value' => (int) ($stages[$stage]->amount ?? 0),
                ], Opportunity::OPEN),
                'follow_ups' => $this->overview->nextFollowUps(self::LIST)->map(fn ($f) => [
                    'id' => $f->id, 'name' => $f->opportunity ? $f->opportunity->partyName() : $f->lead?->customerName(), 'type' => $f->type,
                    'date' => $f->due_on->toDateString(), 'lead_id' => $f->lead_id, 'opportunity_id' => $f->opportunity_id,
                ])->all(),
            ],
        ];
    }

    /** The last 12 months, this one included and only up to today. */
    private function year(): array
    {
        return [now()->startOfMonth()->subMonths(11)->toDateString(), now()->toDateString()];
    }

    /** This month so far, and last month up to the same day. */
    private function compared(string $name, callable $between): array
    {
        $before = now()->subMonthNoOverflow();

        return [
            $name            => $between(now()->startOfMonth()->toDateString(), now()->toDateString()),
            "{$name}_before" => $between($before->copy()->startOfMonth()->toDateString(), $before->toDateString()),
        ];
    }

    private function months(callable $row): array
    {
        return Collection::range(11, 0)->map(fn (int $i) => now()->startOfMonth()->subMonths($i)->format('Y-m'))
            ->map(fn (string $month) => ['date' => $month] + $row($month))->all();
    }

    private function waiting(string ...$names): array
    {
        return array_combine($names, array_map($this->overview->waiting(...), $names));
    }
}
