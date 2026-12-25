<?php

namespace App\Modules\Sales\Services;

use App\Base\BaseService;
use App\Helpers\MoneyHelper;
use App\Modules\Accounting\Models\Voucher;
use App\Modules\Accounting\Services\AccountingService;
use App\Modules\Accounting\Services\CurrencyService;
use App\Modules\Accounting\Services\StatementService;
use App\Modules\Accounting\Services\VoucherService;
use App\Modules\CRM\Services\OpportunityService;
use App\Modules\Inventory\Models\StockLayer;
use App\Modules\Inventory\Models\StockMovement;
use App\Modules\Inventory\Services\ProductTaxService;
use App\Modules\Manufacturing\Services\ReservationService;
use App\Modules\Sales\Models\Customer;
use App\Modules\Sales\Models\Invoice;
use App\Modules\Sales\Models\InvoiceLine;
use App\Modules\Sales\Models\Quotation;
use App\Modules\Sales\Models\QuotationLine;
use App\Modules\Sales\Models\SalesOrder;
use App\Modules\Sales\Models\SalesOrderLine;
use App\Modules\Sales\Repositories\Interfaces\CustomerRepositoryInterface;
use App\Modules\Sales\Repositories\Interfaces\InvoiceRepositoryInterface;
use App\Modules\Sales\Repositories\Interfaces\QuotationRepositoryInterface;
use App\Modules\Sales\Repositories\Interfaces\SalesOrderRepositoryInterface;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class SalesService extends BaseService
{
    public function __construct(
        private readonly CustomerRepositoryInterface    $customers,
        private readonly QuotationRepositoryInterface   $quotations,
        private readonly SalesOrderRepositoryInterface  $orders,
        private readonly InvoiceRepositoryInterface     $invoices,
        private readonly VoucherService                 $vouchers,
        private readonly StatementService               $statements,
        private readonly ProductTaxService              $taxes,
        private readonly AccountingService              $accounting,
        private readonly CurrencyService                $currencies,
        private readonly OpportunityService             $opportunities,
        private readonly ReservationService             $reservations,
    ) {}

    // ── Customers ─────────────────────────────────────────────────────────────

    public function listCustomers(array $filters = []): LengthAwarePaginator
    {
        return $this->customers->list($filters);
    }

    public function getCustomer(int $id): Customer
    {
        return $this->customers->findOrFail($id);
    }

    public function createCustomer(array $data): Customer
    {
        return $this->customers->create($data);
    }

    public function updateCustomer(int $id, array $data): Customer
    {
        return $this->customers->update($this->customers->findOrFail($id), $data);
    }

    public function deleteCustomer(int $id): void
    {
        $this->customers->delete($this->customers->findOrFail($id));
    }

    public function customerStatement(int $id, ?string $from, ?string $to): array
    {
        return $this->statements->party('customer', $id, $from, $to);
    }

    // ── Quotations ────────────────────────────────────────────────────────────

    public function listQuotations(array $filters = []): LengthAwarePaginator
    {
        return $this->quotations->list($filters);
    }

    public function getQuotation(int $id): Quotation
    {
        return $this->quotations->findOrFail($id);
    }

    public function createQuotation(array $data, int $companyId): Quotation
    {
        return DB::transaction(function () use ($data, $companyId) {
            if (! empty($data['opportunity_id'])) {
                $this->opportunities->quoted($data['opportunity_id'], (int) $data['customer_id']);
            }
            $lines = $this->priceLines($data['lines'], $companyId);
            [$subtotal, $tax, $total] = $this->sumLines($lines);

            $quotation = $this->quotations->create([
                'company_id'  => $companyId,
                'customer_id' => $data['customer_id'],
                'opportunity_id' => $data['opportunity_id'] ?? null,
                'date'        => $data['date'],
                'valid_until' => $data['valid_until'] ?? null,
                'status'      => 'draft',
                'currency'    => $this->currencies->resolve($data['currency'] ?? null, null, $companyId)['currency'],
                'subtotal'    => $subtotal,
                'tax'         => $tax,
                'total'       => $total,
                'notes'       => $data['notes'] ?? null,
            ]);

            $this->createQuotationLines($quotation, $lines, $companyId);

            return $this->quotations->findOrFail($quotation->id);
        });
    }

    public function updateQuotation(int $id, array $data, int $companyId): Quotation
    {
        $quotation = $this->quotations->findOrFail($id);

        if ($quotation->status !== 'draft') {
            throw ValidationException::withMessages(['status' => __('Only draft quotations can be edited.')]);
        }
        if ($quotation->opportunity_id && $quotation->customer_id !== (int) $data['customer_id']) {
            throw ValidationException::withMessages(['customer_id' => __('The quotation must be for the customer of the opportunity.')]);
        }

        return DB::transaction(function () use ($quotation, $data, $companyId) {
            $lines = $this->priceLines($data['lines'], $companyId);
            [$subtotal, $tax, $total] = $this->sumLines($lines);

            $before = $quotation->activityLines();
            $quotation->lines()->delete();

            $this->quotations->update($quotation, [
                'customer_id' => $data['customer_id'],
                'date'        => $data['date'],
                'valid_until' => $data['valid_until'] ?? null,
                'currency'    => $this->currencies->resolve($data['currency'] ?? null, null, $companyId)['currency'],
                'subtotal'    => $subtotal,
                'tax'         => $tax,
                'total'       => $total,
                'notes'       => $data['notes'] ?? null,
            ]);

            $this->createQuotationLines($quotation, $lines, $companyId);
            $quotation->logLineChanges($before);

            return $this->quotations->findOrFail($quotation->id);
        });
    }

    public function convertQuotationToOrder(int $id, int $companyId): SalesOrder
    {
        $quotation = $this->quotations->findOrFail($id);

        if ($quotation->status !== 'draft') {
            throw ValidationException::withMessages(['status' => __('Only draft quotations can be converted.')]);
        }

        return DB::transaction(function () use ($quotation, $companyId) {
            $this->quotations->update($quotation, ['status' => 'accepted']);
            if ($quotation->opportunity_id) {
                $this->opportunities->ordered($quotation->opportunity_id);
            }

            $order = $this->orders->create([
                'company_id'   => $companyId,
                'quotation_id' => $quotation->id,
                'customer_id'  => $quotation->customer_id,
                'date'         => now()->toDateString(),
                'status'       => 'confirmed',
                'currency'     => $quotation->currency,
                'subtotal'     => $quotation->subtotal,
                'tax'          => $quotation->tax,
                'total'        => $quotation->total,
            ]);

            foreach ($quotation->lines as $line) {
                SalesOrderLine::create([
                    'company_id'     => $companyId,
                    'sales_order_id' => $order->id,
                    'product_id'     => $line->product_id,
                    'qty'            => $line->qty,
                    'unit_price'     => $line->unit_price,
                    'total'          => $line->total,
                    'tax_rate'       => $line->tax_rate,
                    'tax'            => $line->tax,
                ]);
            }

            return $this->orders->findOrFail($order->id);
        });
    }

    // ── Sales Orders ──────────────────────────────────────────────────────────

    public function listOrders(array $filters = []): LengthAwarePaginator
    {
        return $this->orders->list($filters);
    }

    public function getOrder(int $id): SalesOrder
    {
        return $this->orders->findOrFail($id);
    }

    public function convertOrderToInvoice(int $id, int $companyId): Invoice
    {
        $order = $this->orders->findOrFail($id);

        if (!in_array($order->status, ['confirmed', 'draft'])) {
            throw ValidationException::withMessages(['status' => __('Order cannot be invoiced in its current state.')]);
        }

        if ($order->invoice) {
            throw ValidationException::withMessages(['invoice' => __('This order already has an invoice.')]);
        }

        $termsDays = $order->customer?->payment_terms_days ?? Customer::DEFAULT_PAYMENT_TERMS_DAYS;

        return DB::transaction(function () use ($order, $companyId, $termsDays) {
            $invoice = $this->invoices->create([
                'company_id'     => $companyId,
                'sales_order_id' => $order->id,
                'customer_id'    => $order->customer_id,
                'invoice_number' => $this->invoices->nextInvoiceNumber(),
                'date'           => now()->toDateString(),
                'due_date'       => now()->addDays($termsDays)->toDateString(),
                'status'         => 'draft',
                ...$this->currencies->resolve($order->currency, null, $companyId),
                'subtotal'       => $order->subtotal,
                'tax'            => $order->tax,
                'total'          => $order->total,
                'paid_amount'    => 0,
            ]);

            foreach ($order->lines as $line) {
                InvoiceLine::create([
                    'company_id' => $companyId,
                    'invoice_id' => $invoice->id,
                    'product_id' => $line->product_id,
                    'qty'        => $line->qty,
                    'unit_price' => $line->unit_price,
                    'total'      => $line->total,
                    'tax_rate'   => $line->tax_rate,
                    'tax'        => $line->tax,
                ]);
            }

            $this->orders->update($order, ['status' => 'invoiced']);

            return $this->invoices->findOrFail($invoice->id);
        });
    }

    // ── Invoices ──────────────────────────────────────────────────────────────

    public function listInvoices(array $filters = []): LengthAwarePaginator
    {
        return $this->invoices->list($filters);
    }

    public function getInvoice(int $id): Invoice
    {
        return $this->invoices->findOrFail($id);
    }

    /**
     * $overrideLimit: the user may go over the customer's credit limit and chose to.
     * $exchangeRate: of an invoice in another currency, when it is not the one of the day the invoice was made.
     */
    public function confirmInvoice(int $id, int $warehouseId, int $companyId, ?string $dueDate = null, bool $overrideLimit = false, float|string|null $exchangeRate = null): Invoice
    {
        return DB::transaction(function () use ($id, $warehouseId, $companyId, $dueDate, $overrideLimit, $exchangeRate) {
            $invoice = $this->invoices->lock($id);

            if ($invoice->status !== 'draft') {
                throw ValidationException::withMessages(['status' => __('Only draft invoices can be confirmed.')]);
            }
            if ($dueDate && $dueDate < $invoice->date->toDateString()) {
                throw ValidationException::withMessages(['due_date' => __('The due date cannot be before the invoice date.')]);
            }

            if ($invoice->currency && $exchangeRate) {
                $this->invoices->update($invoice, ['exchange_rate' => $exchangeRate]);
                $invoice->refresh();
            }

            // Locked, so two invoices confirmed together cannot both fit under the limit.
            $customer = $this->customers->lock($invoice->customer_id);
            if (! $overrideLimit) {
                $this->assertWithinCreditLimit($customer, $invoice->base_total);
            }

            $totalCogs = 0;

            foreach ($invoice->lines as $line) {
                $cost = $this->fifoDeduct($line->product_id, $warehouseId, $line->qty, $companyId);
                $line->update(['cost_total' => $cost]);
                $totalCogs += $cost;
            }

            $this->invoices->update($invoice, [
                'status'       => 'unpaid',
                'warehouse_id' => $warehouseId,
                'due_date'     => $dueDate ?? $invoice->due_date,
            ]);

            $this->journalForInvoice($invoice, $totalCogs, $companyId);

            $customer->increment('balance', $invoice->base_total);

            return $this->invoices->findOrFail($invoice->id);
        });
    }

    /** The Pay button on an invoice: a receipt voucher for that invoice. */
    public function recordPayment(array $data, int $companyId): Voucher
    {
        $invoice = $this->invoices->findOrFail($data['invoice_id']);

        return $this->vouchers->create([
            'type'        => 'receipt',
            'date'        => $data['date'] ?? now()->toDateString(),
            'amount'      => $data['amount'],
            'currency'    => $invoice->currency,
            'exchange_rate' => $data['exchange_rate'] ?? null,
            'method'      => $data['method'] ?? 'cash',
            'reference'   => $data['reference'] ?? null,
            'notes'       => $data['notes'] ?? null,
            'party_type'  => 'customer',
            'party_id'    => $invoice->customer_id,
            'allocations' => [['document_id' => $invoice->id, 'amount' => $data['amount']]],
        ], $companyId);
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    /** A limit of 0 means no limit. The balance already counts advances the customer paid. */
    private function assertWithinCreditLimit(Customer $customer, int $total): void
    {
        $owed = $customer->balance + $total;

        if ($customer->credit_limit > 0 && $owed > $customer->credit_limit) {
            throw ValidationException::withMessages(['credit_limit' => __(
                ':name would owe :owed, which is over the credit limit of :limit.',
                ['name' => $customer->name, 'owed' => MoneyHelper::format($owed), 'limit' => MoneyHelper::format($customer->credit_limit)],
            )]);
        }
    }

    /** Adds the total after discount, and the VAT, to each line. */
    private function priceLines(array $lines, int $companyId): array
    {
        return $this->taxes->addTo(array_map(function (array $line) {
            $line['discount'] ??= 0;
            $line['total']      = $line['qty'] * $line['unit_price'] - $line['discount'];

            if ($line['total'] < 0) {
                throw ValidationException::withMessages(['lines' => __('A discount cannot be more than the price of its line.')]);
            }

            return $line;
        }, $lines), $companyId);
    }

    private function sumLines(array $lines): array
    {
        $subtotal = array_sum(array_column($lines, 'total'));
        $tax      = array_sum(array_column($lines, 'tax'));

        return [$subtotal, $tax, $subtotal + $tax];
    }

    private function createQuotationLines(Quotation $quotation, array $lines, int $companyId): void
    {
        foreach ($lines as $line) {
            QuotationLine::create([
                'company_id'   => $companyId,
                'quotation_id' => $quotation->id,
                'product_id'   => $line['product_id'],
                'qty'          => $line['qty'],
                'unit_price'   => $line['unit_price'],
                'discount'     => $line['discount'],
                'total'        => $line['total'],
                'tax_rate'     => $line['tax_rate'],
                'tax'          => $line['tax'],
            ]);
        }
    }

    private function fifoDeduct(int $productId, int $warehouseId, int $qty, int $companyId): int
    {
        $this->reservations->assertFree($productId, $warehouseId, $qty, 'warehouse_id');

        $remaining = $qty;
        $totalCost = 0;

        $layers = StockLayer::where('product_id', $productId)
            ->where('warehouse_id', $warehouseId)
            ->where('qty_remaining', '>', 0)
            ->orderBy('date')
            ->orderBy('id')
            ->get();

        foreach ($layers as $layer) {
            if ($remaining <= 0) {
                break;
            }
            $take       = min($remaining, $layer->qty_remaining);
            $totalCost += $take * $layer->cost_per_unit;
            $layer->decrement('qty_remaining', $take);
            $remaining -= $take;
        }

        if ($remaining > 0) {
            throw ValidationException::withMessages([
                'warehouse_id' => __('Not enough stock in this warehouse. Available: :available, needed: :needed.', ['available' => $qty - $remaining, 'needed' => $qty]),
            ]);
        }

        $costPerUnit = $qty > 0 ? intdiv($totalCost, $qty) : 0;

        StockMovement::create([
            'company_id'    => $companyId,
            'product_id'    => $productId,
            'warehouse_id'  => $warehouseId,
            'type'          => 'out',
            'qty'           => $qty,
            'cost_per_unit' => $costPerUnit,
            'date'          => now()->toDateString(),
        ]);

        return $totalCost;
    }

    private function journalForInvoice(Invoice $invoice, int $cogs, int $companyId): void
    {
        $entry = [
            'date'         => now()->toDateString(),
            'reference'    => $invoice->invoice_number,
            'type'         => 'sale',
            'source_type'  => 'invoice',
            'source_id'    => $invoice->id,
            'warehouse_id' => $invoice->warehouse_id,
        ];

        $tax = MoneyHelper::convert($invoice->tax, $invoice->exchange_rate);

        $this->accounting->postAmounts(
            ['1020' => $invoice->base_total, '4010' => $tax - $invoice->base_total, '2050' => -$tax],
            $entry + ['description' => "Invoice {$invoice->invoice_number}"], $companyId,
        );
        $this->accounting->postAmounts(
            ['5010' => $cogs, '1030' => -$cogs],
            $entry + ['description' => "COGS — {$invoice->invoice_number}"], $companyId,
        );
    }
}
