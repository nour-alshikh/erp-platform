<?php

namespace App\Modules\Reports\Services;

use App\Helpers\BuiltinText;
use App\Base\ListsRecords;
use App\Modules\Accounting\Repositories\Interfaces\AccountRepositoryInterface;
use App\Modules\Accounting\Repositories\Interfaces\JournalEntryRepositoryInterface;
use App\Modules\Accounting\Repositories\Interfaces\ReturnNoteRepositoryInterface;
use App\Modules\Accounting\Repositories\Interfaces\VoucherRepositoryInterface;
use App\Modules\Accounting\Services\StatementService;
use App\Modules\Assets\Repositories\Interfaces\FixedAssetRepositoryInterface;
use App\Modules\HR\Repositories\Interfaces\EmployeeRepositoryInterface;
use App\Modules\HR\Repositories\Interfaces\LeaveRequestRepositoryInterface;
use App\Modules\Inventory\Repositories\Interfaces\ProductRepositoryInterface;
use App\Modules\Inventory\Repositories\Interfaces\StockMovementRepositoryInterface;
use App\Modules\Inventory\Services\InventoryService;
use App\Modules\POS\Repositories\Interfaces\PosSessionRepositoryInterface;
use App\Modules\Purchasing\Repositories\Interfaces\GrnRepositoryInterface;
use App\Modules\Purchasing\Repositories\Interfaces\PurchaseOrderRepositoryInterface;
use App\Modules\Purchasing\Repositories\Interfaces\VendorBillRepositoryInterface;
use App\Modules\Purchasing\Repositories\Interfaces\VendorRepositoryInterface;
use App\Modules\Reports\Exports\Column;
use App\Modules\Reports\Exports\ExportTable;
use App\Modules\Sales\Repositories\Interfaces\CustomerRepositoryInterface;
use App\Modules\Sales\Repositories\Interfaces\InvoiceRepositoryInterface;
use App\Modules\Sales\Repositories\Interfaces\QuotationRepositoryInterface;
use App\Modules\Sales\Repositories\Interfaces\SalesOrderRepositoryInterface;
use App\Modules\Settings\Repositories\Interfaces\ActivityLogRepositoryInterface;
use App\Modules\Budgets\Services\BudgetReportService;
use App\Modules\CRM\Repositories\Interfaces\LeadRepositoryInterface;
use App\Modules\CRM\Repositories\Interfaces\OpportunityRepositoryInterface;
use App\Modules\Manufacturing\Repositories\Interfaces\ManufacturingOrderRepositoryInterface;
use App\Modules\Settings\Repositories\Interfaces\CompanyRepositoryInterface;

/** Every list and report that can be exported. The permission is the one that opens the same screen. */
class ExportCatalog
{
    public function __construct(
        private readonly ReportService $reports,
        private readonly StatementService $statements,
        private readonly CompanyRepositoryInterface $companies,
        private readonly BudgetReportService $budgets,
        private readonly SalesReportService $sales,
    ) {}

    public function find(string $name): ?ExportTable
    {
        return match ($name) {
            'customers'        => $this->customers(),
            'manufacturing-orders' => $this->manufacturingOrders(),
            'leads'            => $this->leads(),
            'opportunities'    => $this->opportunities(),
            'quotations'       => $this->salesDocuments('Quotations', QuotationRepositoryInterface::class, 'QT', [Column::date('Valid until', 'valid_until')]),
            'sales-orders'     => $this->salesDocuments('Sales orders', SalesOrderRepositoryInterface::class, 'SO'),
            'invoices'         => $this->invoices(),
            'sales-returns'    => $this->returns('Sales returns', 'credit', 'view-sales'),
            'vendors'          => $this->vendors(),
            'purchase-orders'  => $this->purchaseOrders(),
            'grn'              => $this->goodsReceived(),
            'bills'            => $this->bills(),
            'purchase-returns' => $this->returns('Purchase returns', 'debit', 'view-purchasing'),
            'products'         => $this->products(),
            'stock-movements'  => $this->movements(),
            'stock-levels'     => $this->levels(),
            'accounts'         => $this->accounts(),
            'journal-entries'  => $this->journalEntries(),
            'receipts'         => $this->vouchers('Receipts', 'receipt'),
            'payments'         => $this->vouchers('Payments', 'payment'),
            'fixed-assets'     => $this->fixedAssets(),
            'employees'        => $this->employees(),
            'leaves'           => $this->leaves(),
            'pos-sessions'     => $this->sessions(),
            'activity'         => $this->activity(),
            'trial-balance'    => $this->trialBalance(),
            'income-statement' => $this->incomeStatement(),
            'balance-sheet'    => $this->balanceSheet(),
            'sales-report'     => $this->sales(),
            'vat-return'       => $this->vatReturn(),
            'budget'           => $this->budget(),
            'ar-aging'         => $this->aging('Receivables aging', 'arAging', 'Customer', 'customer_name', 'Invoice', 'invoice_number'),
            'ap-aging'         => $this->aging('Payables aging', 'apAging', 'Vendor', 'vendor_name', 'Bill', 'bill_number'),
            'ledger'           => $this->ledger(),
            'customer-statement' => $this->partyStatement('Customer statement', 'customer', 'view-sales'),
            'vendor-statement'   => $this->partyStatement('Vendor statement', 'vendor', 'view-purchasing'),
            default            => null,
        };
    }

    /** The amounts of a row are in its own currency, so they can only be added up per currency. */
    private function currency(): Column
    {
        $own = null;

        return Column::text('Currency', function ($row) use (&$own) {
            return $row->currency ?? $own ??= $this->companies->findOrFail($row->company_id)->currency;
        });
    }

    // ── Sales ─────────────────────────────────────────────────────────────────

    private function customers(): ExportTable
    {
        return new ExportTable('Customers', ['view-sales'], [
            Column::text('Name', 'name'),
            Column::text('Phone', 'phone'),
            Column::text('Email', 'email'),
            Column::number('Payment terms (days)', 'payment_terms_days'),
            Column::money('Credit limit', 'credit_limit'),
            Column::money('Balance', 'balance'),
        ], $this->list(CustomerRepositoryInterface::class));
    }

    private function manufacturingOrders(): ExportTable
    {
        return new ExportTable('Manufacturing orders', ['view-inventory'], [
            Column::text('Number', 'number'),
            Column::text('Product', 'product.name'),
            Column::text('Warehouse', 'warehouse.name'),
            Column::date('Date', 'date'),
            Column::choice('Status', 'status'),
            Column::number('Planned quantity', 'qty'),
            Column::number('Made', 'produced_qty'),
            Column::date('Done on', 'done_on'),
            Column::money('Materials', 'material_cost'),
            Column::money('Work', fn ($row) => $row->status === 'done' ? $row->labour_cost : null),
            Column::money('Total cost', 'total_cost'),
        ], $this->list(ManufacturingOrderRepositoryInterface::class));
    }

    private function leads(): ExportTable
    {
        return new ExportTable('Leads', ['view-sales'], [
            Column::text('Name', 'name'),
            Column::text('Company', 'company_name'),
            Column::text('Phone', 'phone'),
            Column::text('Email', 'email'),
            Column::choice('Source', 'source'),
            Column::text('Assigned to', 'assignedTo.name'),
            Column::choice('Status', 'status'),
            Column::text('Customer', 'customer.name'),
            Column::date('Added', 'created_at'),
            Column::text('Notes', 'notes'),
        ], $this->list(LeadRepositoryInterface::class));
    }

    private function opportunities(): ExportTable
    {
        return new ExportTable('Opportunities', ['view-sales'], [
            Column::text('Number', fn ($row) => "OP-{$row->id}"),
            Column::text('Title', 'title'),
            Column::text('Customer', fn ($row) => $row->partyName()),
            Column::money('Expected amount', 'amount'),
            Column::choice('Stage', 'stage'),
            Column::date('Expected on', 'expected_on'),
            Column::date('Closed on', 'closed_on'),
            Column::text('Reason', 'lost_reason'),
            Column::text('Assigned to', 'assignedTo.name'),
        ], $this->list(OpportunityRepositoryInterface::class));
    }

    private function salesDocuments(string $title, string $repository, string $prefix, array $extra = []): ExportTable
    {
        return new ExportTable($title, ['view-sales'], [
            Column::text('Number', fn ($row) => "{$prefix}-{$row->id}"),
            Column::text('Customer', 'customer.name'),
            Column::date('Date', 'date'),
            ...$extra,
            $this->currency(),
            Column::money('Subtotal', 'subtotal'),
            Column::money('VAT', 'tax'),
            Column::money('Total', 'total'),
            Column::choice('Status', 'status'),
        ], $this->list($repository));
    }

    private function invoices(): ExportTable
    {
        return new ExportTable('Invoices', ['view-sales'], [
            Column::text('Number', 'invoice_number'),
            Column::text('Customer', 'customer.name'),
            Column::date('Date', 'date'),
            Column::date('Due date', 'due_date'),
            $this->currency(),
            Column::money('Subtotal', 'subtotal'),
            Column::money('VAT', 'tax'),
            Column::money('Total', 'total'),
            Column::money('Paid', 'paid_amount'),
            Column::money('Returns', 'credited_amount'),
            Column::money('Balance due', 'balance_due'),
            Column::money('Balance due in company currency', 'base_due'),
            Column::choice('Status', 'status'),
        ], $this->list(InvoiceRepositoryInterface::class));
    }

    private function returns(string $title, string $type, string $permission): ExportTable
    {
        return new ExportTable($title, [$permission], [
            Column::text('Number', 'number'),
            Column::text($type === 'credit' ? 'Customer' : 'Vendor', 'party.name'),
            Column::text($type === 'credit' ? 'Invoice' : 'Bill', fn ($row) => $row->invoice?->invoice_number ?? $row->vendorBill?->bill_number),
            Column::date('Date', 'date'),
            $this->currency(),
            Column::money('VAT', 'tax'),
            Column::money('Total', 'total'),
            Column::money('Credit left', 'remaining'),
            Column::date('Cancelled on', 'cancelled_on'),
            Column::text('Notes', 'notes'),
        ], $this->list(ReturnNoteRepositoryInterface::class, ['type' => $type]));
    }

    // ── Purchasing ────────────────────────────────────────────────────────────

    private function vendors(): ExportTable
    {
        return new ExportTable('Vendors', ['view-purchasing'], [
            Column::text('Name', 'name'),
            Column::text('Phone', 'phone'),
            Column::text('Email', 'email'),
            Column::number('Payment terms (days)', 'payment_terms_days'),
            Column::money('Balance', 'balance'),
        ], $this->list(VendorRepositoryInterface::class));
    }

    private function purchaseOrders(): ExportTable
    {
        return new ExportTable('Purchase orders', ['view-purchasing'], [
            Column::text('Number', fn ($row) => "PO-{$row->id}"),
            Column::text('Vendor', 'vendor.name'),
            Column::date('Date', 'date'),
            $this->currency(),
            Column::money('VAT', 'tax'),
            Column::money('Total', 'total'),
            Column::choice('Status', 'status'),
            Column::text('Notes', 'notes'),
        ], $this->list(PurchaseOrderRepositoryInterface::class));
    }

    private function goodsReceived(): ExportTable
    {
        return new ExportTable('Goods received', ['view-purchasing'], [
            Column::text('Number', fn ($row) => "GRN-{$row->id}"),
            Column::text('Purchase order', fn ($row) => "PO-{$row->purchase_order_id}"),
            Column::text('Vendor', 'purchaseOrder.vendor.name'),
            Column::text('Warehouse', 'warehouse.name'),
            Column::date('Date', 'date'),
            Column::choice('Status', 'status'),
            Column::text('Notes', 'notes'),
        ], $this->list(GrnRepositoryInterface::class));
    }

    private function bills(): ExportTable
    {
        return new ExportTable('Vendor bills', ['view-purchasing'], [
            Column::text('Number', 'bill_number'),
            Column::text('Vendor', 'vendor.name'),
            Column::date('Date', 'date'),
            Column::date('Due date', 'due_date'),
            $this->currency(),
            Column::money('VAT', 'tax'),
            Column::money('Total', 'total'),
            Column::money('Paid', 'paid_amount'),
            Column::money('Returns', 'credited_amount'),
            Column::money('Balance due', 'balance_due'),
            Column::money('Balance due in company currency', 'base_due'),
            Column::choice('Status', 'status'),
        ], $this->list(VendorBillRepositoryInterface::class));
    }

    // ── Inventory ─────────────────────────────────────────────────────────────

    private function products(): ExportTable
    {
        return new ExportTable('Products', ['view-inventory'], [
            Column::text('Name', 'name'),
            Column::text('SKU', 'sku'),
            Column::text('Barcode', 'barcode'),
            Column::text('Unit', 'unit_of_measure'),
            Column::number('Reorder point', 'reorder_point'),
            Column::money('Cost price', 'cost_price'),
            Column::money('Selling price', 'selling_price'),
            Column::number('VAT %', 'tax_rate'),
        ], $this->list(ProductRepositoryInterface::class));
    }

    private function movements(): ExportTable
    {
        return new ExportTable('Stock movements', ['manage-stock'], [
            Column::date('Date', 'date'),
            Column::text('Product', 'product.name'),
            Column::text('SKU', 'product.sku'),
            Column::text('Warehouse', 'warehouse.name'),
            Column::choice('Type', 'type'),
            Column::number('Quantity', 'qty'),
            Column::money('Unit cost', 'cost_per_unit'),
        ], $this->list(StockMovementRepositoryInterface::class));
    }

    private function levels(): ExportTable
    {
        return new ExportTable('Stock levels', ['manage-stock'], [
            Column::text('Product', 'product.name'),
            Column::text('SKU', 'product.sku'),
            Column::text('Warehouse', 'warehouse.name'),
            Column::number('Quantity', 'qty'),
            Column::number('Reserved', 'reserved'),
            Column::number('Free', 'free'),
            Column::number('Reorder point', 'product.reorder_point'),
        ], fn () => app(InventoryService::class)->levels());
    }

    // ── Accounting ────────────────────────────────────────────────────────────

    private function accounts(): ExportTable
    {
        return new ExportTable('Chart of accounts', ['view-accounting'], [
            Column::text('Code', 'code'),
            Column::text('Name', fn ($row) => BuiltinText::translate($row->name)),
            Column::choice('Type', 'type'),
            Column::choice('Active', fn ($row) => $row->is_active ? 'yes' : 'no'),
        ], fn () => app(AccountRepositoryInterface::class)->all()->sortBy('code'));
    }

    private function journalEntries(): ExportTable
    {
        return new ExportTable('Journal entries', ['view-accounting'], [
            Column::text('Number', fn ($row) => "JE-{$row->id}"),
            Column::date('Date', 'date'),
            Column::text('Reference', 'reference'),
            Column::text('Description', fn ($row) => BuiltinText::translate($row->description)),
            Column::choice('Type', 'type'),
            Column::money('Amount', 'total_debit'),
            Column::choice('Status', 'status'),
        ], $this->list(JournalEntryRepositoryInterface::class));
    }

    private function vouchers(string $title, string $type): ExportTable
    {
        return new ExportTable($title, ['view-accounting'], [
            Column::text('Number', 'number'),
            Column::date('Date', 'date'),
            Column::text($type === 'receipt' ? 'Received from' : 'Paid to', fn ($row) => $row->party?->name ?? BuiltinText::translate($row->counterAccount?->name)),
            Column::choice('Payment method', fn ($row) => $row->method === 'bank' ? 'bank transfer' : $row->method),
            Column::text('Reference', 'reference'),
            $this->currency(),
            Column::money('Amount', 'amount'),
            Column::money('Advance', 'unallocated'),
            Column::money('Amount in company currency', 'base_amount'),
            Column::choice('Status', 'status'),
            Column::text('Notes', 'notes'),
        ], $this->list(VoucherRepositoryInterface::class, ['type' => $type]));
    }

    private function fixedAssets(): ExportTable
    {
        return new ExportTable('Fixed assets', ['view-accounting'], [
            Column::text('Number', 'number'),
            Column::text('Name', 'name'),
            Column::choice('Category', 'category'),
            Column::text('Serial number', 'serial_number'),
            Column::text('Branch', 'branch.name'),
            Column::date('Purchase date', 'purchase_date'),
            Column::money('Cost', 'cost'),
            Column::number('Life (months)', 'life_months'),
            Column::money('Monthly depreciation', 'monthly_depreciation'),
            Column::money('Accumulated depreciation', 'accumulated_depreciation'),
            Column::money('Book value', 'book_value'),
            Column::choice('Status', 'status'),
        ], $this->list(FixedAssetRepositoryInterface::class));
    }

    // ── HR, POS and settings ──────────────────────────────────────────────────

    private function employees(): ExportTable
    {
        return new ExportTable('Employees', ['view-hr'], [
            Column::text('Name', 'name'),
            Column::text('National ID', 'national_id'),
            Column::text('Department', 'department.name'),
            Column::text('Position', 'position.name'),
            Column::text('Branch', 'branch.name'),
            Column::date('Hire date', 'hire_date'),
            Column::money('Base salary', 'base_salary'),
            Column::choice('Status', 'status'),
        ], $this->list(EmployeeRepositoryInterface::class));
    }

    private function leaves(): ExportTable
    {
        return new ExportTable('Leave requests', ['view-hr'], [
            Column::text('Employee', 'employee.name'),
            Column::text('Leave type', 'leaveType.name'),
            Column::date('From', 'from_date'),
            Column::date('To', 'to_date'),
            Column::choice('Status', 'status'),
            Column::text('Notes', 'notes'),
        ], $this->list(LeaveRequestRepositoryInterface::class));
    }

    private function sessions(): ExportTable
    {
        return new ExportTable('POS sessions', ['manage-pos-sessions'], [
            Column::text('Session', fn ($row) => "#{$row->id}"),
            Column::text('Cashier', 'openedBy.name'),
            Column::text('Warehouse', 'warehouse.name'),
            Column::time('Opened', 'opened_at'),
            Column::time('Closed', 'closed_at'),
            Column::money('Opening float', 'opening_float'),
            Column::money('Expected cash', 'expected_cash'),
            Column::money('Counted cash', 'actual_cash'),
            Column::money('Difference', fn ($row) => $row->actual_cash === null ? null : $row->actual_cash - $row->expected_cash),
            Column::choice('Status', 'status'),
        ], $this->list(PosSessionRepositoryInterface::class));
    }

    private function activity(): ExportTable
    {
        $values = fn (string $side) => fn ($row) => $row->{$side} === null ? null : collect($row->{$side})
            ->map(fn ($value, $field) => $field.': '.(is_array($value) ? implode(' | ', $value) : json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)))
            ->implode("\n");

        return new ExportTable('Activity log', ['view-activity'], [
            Column::time('Time', 'created_at'),
            Column::text('User', fn ($row) => $row->user?->name ?? __('System')),
            Column::choice('Action', 'event'),
            Column::choice('Record type', 'subject_type'),
            Column::text('Record', 'label'),
            Column::text('Old values', $values('old')),
            Column::text('New values', $values('new')),
        ], $this->list(ActivityLogRepositoryInterface::class));
    }

    // ── Reports ───────────────────────────────────────────────────────────────

    private function trialBalance(): ExportTable
    {
        return new ExportTable('Trial balance', ['view-reports'], [
            Column::text('Code', 'code'),
            Column::text('Account', 'name'),
            Column::choice('Type', 'type'),
            Column::money('Debit', 'total_debit'),
            Column::money('Credit', 'total_credit'),
            Column::money('Balance', 'balance'),
        ], function (array $filters) {
            $report = $this->reports->trialBalance(...$this->period($filters));

            return [...$report['rows'], [
                'name' => __('Total'), 'total_debit' => $report['total_debit'], 'total_credit' => $report['total_credit'],
                'balance' => $report['total_debit'] - $report['total_credit'],
            ]];
        });
    }

    private function incomeStatement(): ExportTable
    {
        return new ExportTable('Income statement', ['view-reports'], [
            Column::text('Code', 'code'),
            Column::text('Account', 'name'),
            Column::choice('Type', 'type'),
            Column::money('Amount', 'net'),
        ], function (array $filters) {
            $report = $this->reports->incomeStatement(...[...$this->period($filters), $filters['branch_id'] ?? null]);

            return [
                ...$report['rows']->where('type', 'income'),
                ['name' => __('Total revenue'), 'net' => $report['revenue']],
                ...$report['rows']->where('type', 'expense'),
                ['name' => __('Total expenses'), 'net' => $report['expenses']],
                ['name' => __('Net profit'), 'net' => $report['net_profit']],
            ];
        });
    }

    private function balanceSheet(): ExportTable
    {
        return new ExportTable('Balance sheet', ['view-reports'], [
            Column::text('Code', 'code'),
            Column::text('Account', 'name'),
            Column::choice('Type', 'type'),
            Column::money('Balance', 'balance'),
        ], function (array $filters) {
            $report = $this->reports->balanceSheet($filters['company_id'], $filters['as_of'] ?? now()->toDateString());
            $rows  = $report['rows'];
            $lines = [];
            foreach (['asset' => ['Total assets', 'assets'], 'liability' => ['Total liabilities', 'liabilities'], 'equity' => ['Total equity', 'equity']] as $type => [$label, $total]) {
                $lines = [...$lines, ...$rows->where('type', $type), ['name' => __($label), 'balance' => $report[$total]]];
            }

            return $lines;
        });
    }

    private function budget(): ExportTable
    {
        return new ExportTable('Budget and actual', ['view-reports'], [
            Column::text('Code', 'code'),
            Column::text('Account', 'name'),
            Column::choice('Type', 'type'),
            Column::money('Budget', 'budget'),
            Column::money('Actual', 'actual'),
            Column::money('Difference', 'difference'),
            Column::number('% of budget', 'percent'),
            Column::money('Budget for the year', 'year_budget'),
        ], function (array $filters) {
            $report = $this->budgets->compare($filters['company_id'], $filters['budget_id'] ?? null, $filters['from_month'] ?? null, $filters['to_month'] ?? null);
            if (! $report['budget']) {
                return [];
            }

            return [
                ...$report['rows']->where('type', 'income'),
                ['name' => __('Total revenue')] + $report['totals']['revenue'],
                ...$report['rows']->where('type', 'expense'),
                ['name' => __('Total expenses')] + $report['totals']['expenses'],
                ['name' => __('Net profit')] + $report['totals']['profit'],
            ];
        });
    }

    private function sales(): ExportTable
    {
        return new ExportTable('Sales report', ['view-reports'], [
            Column::text('Item', 'name'),
            Column::number('Invoices and receipts', 'documents'),
            Column::number('Quantity', 'qty'),
            Column::money('Sales', 'sales'),
            Column::money('Returns', 'returns'),
            Column::money('Net sales', 'net'),
            Column::money('Cost', 'cost'),
            Column::money('Profit', 'profit'),
            Column::number('Profit %', 'margin'),
        ], function (array $filters) {
            [$companyId, $from, $to] = $this->period($filters);
            $report = $this->sales->report($companyId, $filters['group'] ?? 'customer', $from, $to);

            return [
                ...array_map(fn (array $row) => ['name' => $row['name'] ?? __('Cash customers (POS)')] + $row, $report['rows']),
                ['name' => __('Total')] + $report['total'],
            ];
        });
    }

    private function vatReturn(): ExportTable
    {
        $names = [
            'invoice' => 'Invoices', 'pos_transaction' => 'POS sales', 'credit_note' => 'Customer returns', 'pos_return' => 'POS returns',
            'grn' => 'Goods received', 'debit_note' => 'Returns to vendors',
            'fixed_asset' => 'Fixed assets', 'asset_disposal' => 'Fixed assets sold',
        ];

        return new ExportTable('VAT return', ['view-reports'], [
            Column::text('Item', 'name'),
            Column::money('Net', 'net'),
            Column::money('VAT', 'tax'),
        ], function (array $filters) use ($names) {
            $report = $this->reports->vatReturn(...$this->period($filters));
            $rows   = fn (string $side, string $total) => [
                ...array_map(fn (array $row) => ['name' => __($names[$row['source']])] + $row, $report[$side]['rows']),
                ['name' => __($total), 'net' => $report[$side]['net'], 'tax' => $report[$side]['tax']],
            ];

            return [
                ...$rows('sales', 'Total sales'),
                ...$rows('purchases', 'Total purchases'),
                ['name' => __('VAT to pay'), 'tax' => $report['payable']],
            ];
        });
    }

    private function aging(string $title, string $report, string $party, string $partyKey, string $document, string $documentKey): ExportTable
    {
        return new ExportTable($title, ['view-reports'], [
            Column::text($party, $partyKey),
            Column::text($document, $documentKey),
            Column::date('Due date', 'due_date'),
            Column::number('Days overdue', fn ($row) => isset($row['days_overdue']) ? max($row['days_overdue'], 0) : null),
            Column::money('Balance due', 'balance_due'),
        ], function (array $filters) use ($report, $partyKey) {
            $data = $this->reports->{$report}($filters['company_id']);

            return [...$data['rows'], [$partyKey => __('Total'), 'balance_due' => $data['total']]];
        });
    }

    private function ledger(): ExportTable
    {
        return new ExportTable('Account ledger', ['view-accounting'], $this->statementColumns(),
            fn (array $filters) => $this->statementRows($this->statements->ledger((int) ($filters['account_id'] ?? 0), $filters['from'] ?? null, $filters['to'] ?? null)));
    }

    private function partyStatement(string $title, string $type, string $permission): ExportTable
    {
        return new ExportTable($title, [$permission], $this->statementColumns(),
            fn (array $filters) => $this->statementRows($this->statements->party($type, (int) ($filters['party_id'] ?? 0), $filters['from'] ?? null, $filters['to'] ?? null)));
    }

    /** Like the screens, the reports start from the first day of this month. */
    private function period(array $filters): array
    {
        return [
            $filters['company_id'],
            $filters['from'] ?? now()->startOfMonth()->toDateString(),
            $filters['to'] ?? now()->toDateString(),
        ];
    }

    private function statementColumns(): array
    {
        $kinds = [
            'invoice' => 'Invoice', 'bill' => 'Vendor bill', 'voucher' => 'Voucher', 'voucher_cancelled' => 'Voucher cancelled',
            'invoice_cancelled' => 'Invoice cancelled', 'credit_note' => 'Return (credit note)', 'debit_note' => 'Return (debit note)',
            'credit_note_cancelled' => 'Return cancelled', 'debit_note_cancelled' => 'Return cancelled', 'exchange_difference' => 'Exchange difference',
        ];

        return [
            Column::date('Date', 'date'),
            Column::text('Reference', 'reference'),
            Column::text('Description', fn ($row) => $row['description'] ?? (isset($row['kind']) ? __($kinds[$row['kind']]) : null)),
            Column::money('Debit', 'debit'),
            Column::money('Credit', 'credit'),
            Column::money('Balance', 'balance'),
        ];
    }

    private function statementRows(array $statement): array
    {
        return [
            ['date' => $statement['from_date'], 'description' => __('Opening balance'), 'balance' => $statement['opening_balance']],
            ...$statement['rows'],
            [
                'date' => $statement['to_date'], 'description' => __('Closing balance'), 'debit' => $statement['total_debit'],
                'credit' => $statement['total_credit'], 'balance' => $statement['closing_balance'],
            ],
        ];
    }

    /** The rows of a list screen, with the same filters. */
    private function list(string $repository, array $fixed = []): \Closure
    {
        return function (array $filters, int $limit) use ($repository, $fixed) {
            /** @var ListsRecords $records */
            $records = app($repository);

            return $records->matching($fixed + $filters, $limit);
        };
    }
}
