<?php

namespace App\Modules\Reports\Services;

use App\Helpers\BuiltinText;
use App\Base\BaseService;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

class ReportService extends BaseService
{
    // ── Trial Balance ─────────────────────────────────────────────────────────

    public function trialBalance(int $companyId, string $fromDate, string $toDate): array
    {
        $rows = DB::table('journal_lines')
            ->join('accounts', 'journal_lines.account_id', '=', 'accounts.id')
            ->join('journal_entries', 'journal_lines.journal_entry_id', '=', 'journal_entries.id')
            ->where('journal_entries.status', 'posted')
            ->whereNull('journal_lines.deleted_at')
            ->where('journal_entries.company_id', $companyId)
            ->whereBetween('journal_entries.date', [$fromDate, $toDate])
            ->groupBy('accounts.id', 'accounts.code', 'accounts.name', 'accounts.type')
            ->orderBy('accounts.code')
            ->select([
                'accounts.code',
                'accounts.name',
                'accounts.type',
                DB::raw('SUM(journal_lines.debit)  as total_debit'),
                DB::raw('SUM(journal_lines.credit) as total_credit'),
            ])
            ->get()
            ->map(fn ($r) => [
                'code'         => $r->code,
                'name'         => BuiltinText::translate($r->name),
                'type'         => $r->type,
                'total_debit'  => (int) $r->total_debit,
                'total_credit' => (int) $r->total_credit,
                'balance'      => (int) $r->total_debit - (int) $r->total_credit,
            ]);

        return [
            'from_date'    => $fromDate,
            'to_date'      => $toDate,
            'rows'         => $rows->values(),
            'total_debit'  => $rows->sum('total_debit'),
            'total_credit' => $rows->sum('total_credit'),
        ];
    }

    // ── Income Statement (P&L) ────────────────────────────────────────────────

    /** @param string|null $branch a branch id, 'none' for what has no branch, or null for the whole company */
    public function incomeStatement(int $companyId, string $fromDate, string $toDate, ?string $branch = null): array
    {
        $rows = $this->incomeLines($companyId, $fromDate, $toDate)
            ->when($branch, fn ($q) => $branch === 'none'
                ? $q->whereNull('journal_lines.branch_id')
                : $q->where('journal_lines.branch_id', (int) $branch))
            ->groupBy('accounts.id', 'accounts.code', 'accounts.name', 'accounts.type')
            ->orderBy('accounts.code')
            ->select([
                'accounts.code',
                'accounts.name',
                'accounts.type',
                DB::raw('SUM(journal_lines.debit)  as total_debit'),
                DB::raw('SUM(journal_lines.credit) as total_credit'),
            ])
            ->get()
            ->map(fn ($r) => [
                'code'         => $r->code,
                'name'         => BuiltinText::translate($r->name),
                'type'         => $r->type,
                'total_debit'  => (int) $r->total_debit,
                'total_credit' => (int) $r->total_credit,
                // Income: net = credit − debit; Expense: net = debit − credit
                'net'          => $r->type === 'income'
                    ? (int) $r->total_credit - (int) $r->total_debit
                    : (int) $r->total_debit  - (int) $r->total_credit,
            ]);

        $revenue  = $rows->where('type', 'income')->sum('net');
        $expenses = $rows->where('type', 'expense')->sum('net');

        return [
            'from_date'  => $fromDate,
            'to_date'    => $toDate,
            'revenue'    => $revenue,
            'expenses'   => $expenses,
            'net_profit' => $revenue - $expenses,
            'rows'       => $rows->values(),
            'branches'   => $branch ? [] : $this->incomeByBranch($companyId, $fromDate, $toDate),
        ];
    }

    /** Revenue, expenses and profit of each branch. They add up to the statement of the company. */
    private function incomeByBranch(int $companyId, string $fromDate, string $toDate): array
    {
        $rows = $this->incomeLines($companyId, $fromDate, $toDate)
            ->leftJoin('branches', 'branches.id', '=', 'journal_lines.branch_id')
            ->groupBy('branches.id', 'branches.name')
            ->orderByRaw('branches.id IS NULL, branches.name')
            // Two sums and then the difference: the columns are unsigned, so a line cannot be subtracted below zero.
            ->selectRaw("branches.id, branches.name,
                SUM(IF(accounts.type = 'income', credit, 0)) - SUM(IF(accounts.type = 'income', debit, 0)) as revenue,
                SUM(IF(accounts.type = 'expense', debit, 0)) - SUM(IF(accounts.type = 'expense', credit, 0)) as expenses")
            ->get();

        // Nothing to compare in a company that does not use branches.
        return $rows->whereNotNull('id')->isEmpty() ? [] : $rows->map(fn ($r) => [
            'id'         => $r->id,
            'name'       => $r->name ?? __('No branch'),
            'revenue'    => (int) $r->revenue,
            'expenses'   => (int) $r->expenses,
            'net_profit' => (int) $r->revenue - (int) $r->expenses,
        ])->all();
    }

    private function incomeLines(int $companyId, string $fromDate, string $toDate): Builder
    {
        return DB::table('journal_lines')
            ->join('accounts', 'journal_lines.account_id', '=', 'accounts.id')
            ->join('journal_entries', 'journal_lines.journal_entry_id', '=', 'journal_entries.id')
            ->where('journal_entries.status', 'posted')
            ->whereNull('journal_lines.deleted_at')
            ->where('journal_entries.company_id', $companyId)
            ->whereIn('accounts.type', ['income', 'expense'])
            ->whereBetween('journal_entries.date', [$fromDate, $toDate]);
    }

    // ── Balance Sheet ─────────────────────────────────────────────────────────

    public function balanceSheet(int $companyId, string $asOfDate): array
    {
        $rows = DB::table('journal_lines')
            ->join('accounts', 'journal_lines.account_id', '=', 'accounts.id')
            ->join('journal_entries', 'journal_lines.journal_entry_id', '=', 'journal_entries.id')
            ->where('journal_entries.status', 'posted')
            ->whereNull('journal_lines.deleted_at')
            ->where('journal_entries.company_id', $companyId)
            ->where('journal_entries.date', '<=', $asOfDate)
            ->whereIn('accounts.type', ['asset', 'liability', 'equity'])
            ->groupBy('accounts.id', 'accounts.code', 'accounts.name', 'accounts.type')
            ->orderBy('accounts.code')
            ->select([
                'accounts.code',
                'accounts.name',
                'accounts.type',
                DB::raw('SUM(journal_lines.debit)  as total_debit'),
                DB::raw('SUM(journal_lines.credit) as total_credit'),
            ])
            ->get()
            ->map(fn ($r) => [
                'code'         => $r->code,
                'name'         => BuiltinText::translate($r->name),
                'type'         => $r->type,
                'total_debit'  => (int) $r->total_debit,
                'total_credit' => (int) $r->total_credit,
                // Assets increase with debit; liabilities/equity increase with credit
                'balance'      => $r->type === 'asset'
                    ? (int) $r->total_debit  - (int) $r->total_credit
                    : (int) $r->total_credit - (int) $r->total_debit,
            ]);

        // Income and expense accounts are not closed to Retained Earnings, so the
        // cumulative profit (or loss) must appear under equity for A = L + E to hold.
        $pl = DB::table('journal_lines')
            ->join('accounts', 'journal_lines.account_id', '=', 'accounts.id')
            ->join('journal_entries', 'journal_lines.journal_entry_id', '=', 'journal_entries.id')
            ->where('journal_entries.status', 'posted')
            ->whereNull('journal_lines.deleted_at')
            ->where('journal_entries.company_id', $companyId)
            ->where('journal_entries.date', '<=', $asOfDate)
            ->whereIn('accounts.type', ['income', 'expense'])
            ->selectRaw('COALESCE(SUM(journal_lines.credit), 0) - COALESCE(SUM(journal_lines.debit), 0) as net')
            ->value('net');

        if ((int) $pl !== 0) {
            $rows->push([
                'code'         => '',
                'name'         => BuiltinText::translate('Current Year Earnings'),
                'type'         => 'equity',
                'total_debit'  => 0,
                'total_credit' => 0,
                'balance'      => (int) $pl,
            ]);
        }

        $assets      = $rows->where('type', 'asset')->sum('balance');
        $liabilities = $rows->where('type', 'liability')->sum('balance');
        $equity      = $rows->where('type', 'equity')->sum('balance');

        return [
            'as_of_date'  => $asOfDate,
            'assets'      => $assets,
            'liabilities' => $liabilities,
            'equity'      => $equity,
            'rows'        => $rows->values(),
        ];
    }

    // ── AR Aging ──────────────────────────────────────────────────────────────

    public function arAging(int $companyId): array
    {
        $rows = DB::table('invoices')
            ->join('customers', 'invoices.customer_id', '=', 'customers.id')
            ->where('invoices.company_id', $companyId)
            ->whereIn('invoices.status', ['unpaid', 'partial'])
            ->orderByRaw('COALESCE(invoices.due_date, invoices.date)')
            ->select([
                'customers.name as customer_name',
                'invoices.invoice_number',
                DB::raw('COALESCE(invoices.due_date, invoices.date) as due_date'),
                DB::raw('(invoices.base_total - invoices.base_settled) as balance_due'),
                'invoices.currency',
                DB::raw('(invoices.total - invoices.paid_amount - invoices.credited_amount) as currency_due'),
            ])
            ->selectRaw('DATEDIFF(?, COALESCE(invoices.due_date, invoices.date)) as days_overdue', [now()->toDateString()])
            ->get()
            ->map(fn ($r) => [
                'customer_name'  => $r->customer_name,
                'invoice_number' => $r->invoice_number,
                'due_date'       => $r->due_date,
                'balance_due'    => (int) $r->balance_due,
                // The same balance in the currency of the invoice, when it is another one.
                'currency'       => $r->currency,
                'currency_due'   => (int) $r->currency_due,
                'days_overdue'   => (int) $r->days_overdue,
            ]);

        $buckets = $this->buildBuckets($rows->all(), 'balance_due', 'days_overdue');

        return [
            'rows'    => $rows->values(),
            'buckets' => $buckets,
            'total'   => array_sum($buckets),
        ];
    }

    // ── AP Aging ──────────────────────────────────────────────────────────────

    public function apAging(int $companyId): array
    {
        $rows = DB::table('vendor_bills')
            ->join('vendors', 'vendor_bills.vendor_id', '=', 'vendors.id')
            ->where('vendor_bills.company_id', $companyId)
            ->whereIn('vendor_bills.status', ['unpaid', 'partial'])
            ->orderByRaw('COALESCE(vendor_bills.due_date, vendor_bills.date)')
            ->select([
                'vendors.name as vendor_name',
                'vendor_bills.bill_number',
                DB::raw('COALESCE(vendor_bills.due_date, vendor_bills.date) as due_date'),
                DB::raw('(vendor_bills.base_total - vendor_bills.base_settled) as balance_due'),
                'vendor_bills.currency',
                DB::raw('(vendor_bills.total - vendor_bills.paid_amount - vendor_bills.credited_amount) as currency_due'),
            ])
            ->selectRaw('DATEDIFF(?, COALESCE(vendor_bills.due_date, vendor_bills.date)) as days_overdue', [now()->toDateString()])
            ->get()
            ->map(fn ($r) => [
                'vendor_name'  => $r->vendor_name,
                'bill_number'  => $r->bill_number,
                'due_date'     => $r->due_date,
                'balance_due'  => (int) $r->balance_due,
                'currency'     => $r->currency,
                'currency_due' => (int) $r->currency_due,
                'days_overdue' => (int) $r->days_overdue,
            ]);

        $buckets = $this->buildBuckets($rows->all(), 'balance_due', 'days_overdue');

        return [
            'rows'    => $rows->values(),
            'buckets' => $buckets,
            'total'   => array_sum($buckets),
        ];
    }

    // ── VAT return ────────────────────────────────────────────────────────────

    /** Documents that charge or pay VAT => [side, account that holds the amount before VAT]. */
    private const VAT_SOURCES = [
        'invoice'         => ['sales', '4010'],
        'pos_transaction' => ['sales', '4020'],
        'credit_note'     => ['sales', '4030'],
        'pos_return'      => ['sales', '4030'],
        'grn'             => ['purchases', '1030'],
        'debit_note'      => ['purchases', '1030'],
        'fixed_asset'     => ['purchases', '1110'],
        // The price is everything in the entry except the money and the VAT.
        'asset_disposal'  => ['sales', '1110', '1120', '4110', '5110', '5120'],
    ];

    /**
     * VAT on sales less VAT on purchases. Read from the posted entries, so it always agrees with
     * accounts 2050 and 1060. Returns and cancellations count in the period they were made.
     */
    public function vatReturn(int $companyId, string $fromDate, string $toDate): array
    {
        // Debit − credit for each source and account.
        $amounts = DB::table('journal_lines')
            ->join('accounts', 'journal_lines.account_id', '=', 'accounts.id')
            ->join('journal_entries', 'journal_lines.journal_entry_id', '=', 'journal_entries.id')
            ->where('journal_entries.status', 'posted')
            ->whereNull('journal_lines.deleted_at')
            ->where('journal_entries.company_id', $companyId)
            ->whereBetween('journal_entries.date', [$fromDate, $toDate])
            ->whereIn('accounts.code', ['1030', '1060', '2050', '4010', '4020', '4030', '1110', '1120', '4110', '5110', '5120'])
            ->groupBy('journal_entries.source_type', 'accounts.code')
            ->selectRaw('journal_entries.source_type as source, accounts.code, CAST(SUM(journal_lines.debit) - SUM(journal_lines.credit) AS SIGNED) as amount')
            ->get();
        $amount = fn (string $source, string ...$codes) => (int) $amounts->where('source', $source)->whereIn('code', $codes)->sum('amount');

        $rows = ['sales' => [], 'purchases' => []];
        foreach (self::VAT_SOURCES as $source => $accounts) {
            $side = array_shift($accounts);
            $sign = $side === 'sales' ? -1 : 1;
            $rows[$side][] = [
                'source' => $source,
                'net'    => $sign * $amount($source, ...$accounts),
                'tax'    => $sign * $amount($source, $side === 'sales' ? '2050' : '1060'),
            ];
        }

        $sections = array_map(fn (array $list) => [
            'rows' => $list,
            'net'  => array_sum(array_column($list, 'net')),
            'tax'  => array_sum(array_column($list, 'tax')),
        ], $rows);

        // Manual entries and vouchers: VAT on expenses, or paying the tax authority. Shown for review, not counted.
        $others = $amounts->whereNotIn('source', array_keys(self::VAT_SOURCES));

        return [
            'from_date' => $fromDate,
            'to_date'   => $toDate,
            ...$sections,
            'payable'   => $sections['sales']['tax'] - $sections['purchases']['tax'],
            'other'     => [
                'vat_payable'    => -(int) $others->where('code', '2050')->sum('amount'),
                'vat_receivable' => (int) $others->where('code', '1060')->sum('amount'),
            ],
        ];
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private function buildBuckets(array $rows, string $amtKey, string $daysKey): array
    {
        $buckets = ['current' => 0, '1_30' => 0, '31_60' => 0, '61_90' => 0, 'over_90' => 0];

        foreach ($rows as $row) {
            $days = is_array($row) ? (int) $row[$daysKey] : (int) $row->$daysKey;
            $amt  = is_array($row) ? (int) $row[$amtKey]  : (int) $row->$amtKey;

            if ($days <= 0)      $buckets['current'] += $amt;
            elseif ($days <= 30) $buckets['1_30']    += $amt;
            elseif ($days <= 60) $buckets['31_60']   += $amt;
            elseif ($days <= 90) $buckets['61_90']   += $amt;
            else                 $buckets['over_90'] += $amt;
        }

        return $buckets;
    }
}
