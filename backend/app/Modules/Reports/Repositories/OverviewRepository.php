<?php

namespace App\Modules\Reports\Repositories;

use App\Modules\Accounting\Models\Account;
use App\Modules\Accounting\Models\BankStatementLine;
use App\Modules\Accounting\Models\JournalEntry;
use App\Modules\Accounting\Models\JournalLine;
use App\Modules\Accounting\Models\ReturnNote;
use App\Modules\Accounting\Models\Voucher;
use App\Modules\CRM\Models\FollowUp;
use App\Modules\CRM\Models\Lead;
use App\Modules\CRM\Models\Opportunity;
use App\Modules\HR\Models\Attendance;
use App\Modules\HR\Models\Employee;
use App\Modules\HR\Models\LeaveRequest;
use App\Modules\HR\Models\PayrollRun;
use App\Modules\Inventory\Models\Product;
use App\Modules\Inventory\Models\StockLayer;
use App\Modules\Inventory\Models\StockMovement;
use App\Modules\Manufacturing\Models\ManufacturingOrder;
use App\Modules\Purchasing\Models\GoodsReceivedNote;
use App\Modules\Purchasing\Models\PurchaseOrder;
use App\Modules\Purchasing\Models\Vendor;
use App\Modules\Purchasing\Models\VendorBill;
use App\Modules\Sales\Models\Invoice;
use App\Modules\Sales\Models\Quotation;
use App\Modules\Sales\Models\SalesOrder;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Collection as Rows;

/**
 * The figures on the first page of each module. The models keep every query to the active company.
 * Amounts are in the company's currency.
 */
class OverviewRepository
{
    private const OPEN = ['unpaid', 'partial'];

    /** Before VAT, in the company's currency. */
    private const NET = 'ROUND((total - tax) * exchange_rate)';

    // ── How many wait for someone. Each count is what its list shows with the same filter. ──

    /** @var array<string, array{class-string, string}> documents counted by one status */
    private const WAITING = [
        'quotations_draft'     => [Quotation::class, 'draft'],
        'orders_to_invoice'    => [SalesOrder::class, 'confirmed'],
        'invoices_draft'       => [Invoice::class, 'draft'],
        'purchase_orders_draft' => [PurchaseOrder::class, 'draft'],
        'grn_draft'            => [GoodsReceivedNote::class, 'draft'],
        'manufacturing_planned' => [ManufacturingOrder::class, 'planned'],
        'journal_draft'        => [JournalEntry::class, 'draft'],
        'leaves_pending'       => [LeaveRequest::class, 'pending'],
        'payroll_draft'        => [PayrollRun::class, 'draft'],
        'leads_new'            => [Lead::class, 'new'],
    ];

    public function waiting(string $name): int
    {
        [$model, $status] = self::WAITING[$name];

        return $model::where('status', $status)->count();
    }

    public function goodsToReceive(): int
    {
        return PurchaseOrder::whereIn('status', ['sent', 'partially_received'])->count();
    }

    public function unmatchedBankLines(): int
    {
        return BankStatementLine::whereNull('bank_match_id')->count();
    }

    public function followUpsDue(): int
    {
        return FollowUp::whereNull('done_on')->where('due_on', '<=', $this->today())->count();
    }

    public function lateOpportunities(): int
    {
        return Opportunity::whereIn('stage', Opportunity::OPEN)->where('expected_on', '<', $this->today())->count();
    }

    // ── Invoices and bills ────────────────────────────────────────────────────

    /** What is still to be paid, all of it or what is due up to a date. Returns [count, amount]. */
    public function unpaid(string $model, ?string $dueBy = null): array
    {
        $row = $this->open($model)->when($dueBy, fn ($q) => $q->where('due_date', '<=', $dueBy))
            ->selectRaw('COUNT(*) as documents, COALESCE(SUM(base_total - base_settled), 0) as amount')->first();

        return [(int) $row->documents, (int) $row->amount];
    }

    /** The bills to pay first. */
    public function nextBills(int $limit): Collection
    {
        return $this->open(VendorBill::class)->with('vendor')->whereNotNull('due_date')
            ->orderBy('due_date')->orderBy('id')->limit($limit)->get();
    }

    /** Money received from customers or paid to vendors. */
    public function settled(string $partyType, string $from, string $to): int
    {
        return (int) Voucher::where('status', 'posted')->where('type', $partyType === 'customer' ? 'receipt' : 'payment')
            ->where('party_type', $partyType)->whereBetween('date', [$from, $to])->sum('base_amount');
    }

    /** Bills less what was returned, before VAT, by month or by vendor. Opening bills are older purchases. */
    public function purchases(string $from, string $to, string $by): Rows
    {
        $sum = fn (Builder $query, string $vendor) => $query->whereBetween('date', [$from, $to])
            ->selectRaw(($by === 'month' ? "DATE_FORMAT(date, '%Y-%m')" : $vendor).' as name, SUM('.self::NET.') as amount')
            ->groupBy('name')->pluck('amount', 'name');

        $returned = $sum(ReturnNote::where('type', 'debit')->whereNull('cancelled_on'), 'party_id');
        $bought   = $sum(VendorBill::where('is_opening', false), 'vendor_id');

        return $bought->keys()->concat($returned->keys())->unique()
            ->mapWithKeys(fn ($name) => [$name => (int) ($bought[$name] ?? 0) - (int) ($returned[$name] ?? 0)]);
    }

    public function vendorNames(Rows $ids): Rows
    {
        return Vendor::withTrashed()->whereIn('id', $ids)->pluck('name', 'id');
    }

    // ── Inventory ─────────────────────────────────────────────────────────────

    public function products(): int
    {
        return Product::count();
    }

    public function stockValue(): int
    {
        return (int) StockLayer::sum(StockLayer::raw('qty_remaining * cost_per_unit'));
    }

    /** The cost of what came in and what went out, per month. Transfers do not change the stock. */
    public function movements(string $from, string $to): Collection
    {
        return StockMovement::whereIn('type', ['in', 'out'])->whereBetween('date', [$from, $to])
            ->selectRaw("DATE_FORMAT(date, '%Y-%m') as month, SUM(IF(type = 'in', qty * cost_per_unit, 0)) as came_in, SUM(IF(type = 'out', qty * cost_per_unit, 0)) as went_out")
            ->groupBy('month')->get()->keyBy('month');
    }

    public function mostStock(int $limit): Collection
    {
        return StockLayer::with('product')->whereHas('product')->where('qty_remaining', '>', 0)
            ->groupBy('product_id')->selectRaw('product_id, SUM(qty_remaining) as qty, SUM(qty_remaining * cost_per_unit) as value')
            ->orderByDesc('value')->orderBy('product_id')->limit($limit)->get();
    }

    // ── Accounting ────────────────────────────────────────────────────────────

    /** Cash and bank accounts with what is in them, most first. */
    public function cashAccounts(): Collection
    {
        $balances = JournalLine::whereHas('journalEntry', fn ($q) => $q->where('status', 'posted'))
            ->groupBy('account_id')->selectRaw('account_id, SUM(debit) - SUM(credit) as balance')->pluck('balance', 'account_id');

        return Account::where('is_cash', true)->get()
            ->each(fn (Account $account) => $account->setAttribute('balance', (int) ($balances[$account->id] ?? 0)))
            ->filter(fn (Account $account) => $account->is_active || $account->balance !== 0)
            ->sortByDesc('balance')->values();
    }

    // ── HR ────────────────────────────────────────────────────────────────────

    public function employees(): int
    {
        return Employee::where('status', 'active')->count();
    }

    public function departments(): Collection
    {
        return Employee::where('status', 'active')->with('department')
            ->groupBy('department_id')->selectRaw('department_id, COUNT(*) as people')->orderByDesc('people')->orderBy('department_id')->get();
    }

    /** Active employees of whom nothing is known today: no attendance and no leave. */
    public function unrecordedToday(): int
    {
        return Employee::where('status', 'active')
            ->whereDoesntHave('attendance', fn ($q) => $q->where('date', $this->today()))
            ->whereDoesntHave('leaveRequests', fn ($q) => $this->onLeave($q))
            ->count();
    }

    public function onLeaveToday(): int
    {
        return LeaveRequest::where(fn ($q) => $this->onLeave($q))->distinct()->count('employee_id');
    }

    /** Approved leaves that are not over yet, the nearest first. */
    public function nextLeaves(int $limit): Collection
    {
        return LeaveRequest::with(['employee', 'leaveType'])->where('status', 'approved')->where('to_date', '>=', $this->today())
            ->orderBy('from_date')->orderBy('id')->limit($limit)->get();
    }

    public function attendance(string $from, string $to): Collection
    {
        return Attendance::whereBetween('date', [$from, $to])
            ->selectRaw("DATE_FORMAT(date, '%Y-%m-%d') as day, SUM(type = 'present') as present, SUM(type = 'absent') as absent, SUM(type = 'leave') as on_leave")
            ->groupBy('day')->get()->keyBy('day');
    }

    /** The newest payroll that was approved, with its net salaries. */
    public function lastPayroll(): ?PayrollRun
    {
        return PayrollRun::where('status', '!=', 'draft')
            ->withSum(['payrollItems as earnings' => fn ($q) => $q->reorder()->where('type', 'earning')], 'amount')
            ->withSum(['payrollItems as deductions' => fn ($q) => $q->reorder()->where('type', 'deduction')], 'amount')
            ->orderByDesc('year')->orderByDesc('month')->first();
    }

    // ── CRM ───────────────────────────────────────────────────────────────────

    /** Open opportunities by stage: count and amount. */
    public function openStages(): Collection
    {
        return Opportunity::whereIn('stage', Opportunity::OPEN)->groupBy('stage')
            ->selectRaw('stage, COUNT(*) as deals, SUM(amount) as amount')->get()->keyBy('stage');
    }

    public function newLeads(string $from, string $to): int
    {
        return Lead::whereBetween('created_at', [$from, $to.' 23:59:59'])->count();
    }

    /** What was won and lost between two days: amounts and how many. By month, or all together. */
    public function closed(string $from, string $to, bool $byMonth = true): Collection
    {
        $month = $byMonth ? "DATE_FORMAT(closed_on, '%Y-%m')" : "'all'";

        return Opportunity::whereIn('stage', ['won', 'lost'])->whereBetween('closed_on', [$from, $to])
            ->selectRaw("{$month} as month, SUM(IF(stage = 'won', amount, 0)) as won, SUM(IF(stage = 'lost', amount, 0)) as lost, SUM(stage = 'won') as won_count, COUNT(*) as closed_count")
            ->groupBy('month')->get()->keyBy('month');
    }

    public function nextFollowUps(int $limit): Collection
    {
        return FollowUp::with(['lead', 'opportunity.lead', 'opportunity.customer'])->whereNull('done_on')
            ->orderBy('due_on')->orderBy('id')->limit($limit)->get();
    }

    private function open(string $model): Builder
    {
        return $model::whereIn('status', self::OPEN);
    }

    private function onLeave(Builder $query): Builder
    {
        return $query->where('status', 'approved')->where('from_date', '<=', $this->today())->where('to_date', '>=', $this->today());
    }

    private function today(): string
    {
        return now()->toDateString();
    }
}
