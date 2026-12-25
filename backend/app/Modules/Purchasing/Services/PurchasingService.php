<?php

namespace App\Modules\Purchasing\Services;

use App\Base\BaseService;
use App\Helpers\MoneyHelper;
use App\Modules\Accounting\Models\Voucher;
use App\Modules\Accounting\Services\AccountingService;
use App\Modules\Accounting\Services\CurrencyService;
use App\Modules\Accounting\Services\StatementService;
use App\Modules\Accounting\Services\VoucherService;
use App\Modules\Inventory\Models\StockLayer;
use App\Modules\Inventory\Models\StockMovement;
use App\Modules\Inventory\Services\ProductTaxService;
use App\Modules\Purchasing\Models\GoodsReceivedNote;
use App\Modules\Purchasing\Models\GrnLine;
use App\Modules\Purchasing\Models\PurchaseOrder;
use App\Modules\Purchasing\Models\PurchaseOrderLine;
use App\Modules\Purchasing\Models\VendorBill;
use App\Modules\Purchasing\Repositories\Interfaces\GrnRepositoryInterface;
use App\Modules\Purchasing\Repositories\Interfaces\PurchaseOrderRepositoryInterface;
use App\Modules\Purchasing\Repositories\Interfaces\VendorBillRepositoryInterface;
use App\Modules\Purchasing\Repositories\Interfaces\VendorRepositoryInterface;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PurchasingService extends BaseService
{
    public function __construct(
        private readonly VendorRepositoryInterface       $vendors,
        private readonly PurchaseOrderRepositoryInterface $pos,
        private readonly GrnRepositoryInterface          $grns,
        private readonly VendorBillRepositoryInterface   $bills,
        private readonly VoucherService                  $vouchers,
        private readonly StatementService                $statements,
        private readonly ProductTaxService               $taxes,
        private readonly AccountingService               $accounting,
        private readonly CurrencyService                 $currencies,
    ) {}

    // ── Vendors ───────────────────────────────────────────────────────────────

    public function listVendors(array $filters = []): LengthAwarePaginator
    {
        return $this->vendors->list($filters);
    }

    public function getVendor(int $id)
    {
        return $this->vendors->findOrFail($id);
    }

    public function createVendor(array $data)
    {
        return $this->vendors->create($data);
    }

    public function updateVendor(int $id, array $data)
    {
        return $this->vendors->update($this->vendors->findOrFail($id), $data);
    }

    public function deleteVendor(int $id): void
    {
        $this->vendors->delete($this->vendors->findOrFail($id));
    }

    public function vendorStatement(int $id, ?string $from, ?string $to): array
    {
        return $this->statements->party('vendor', $id, $from, $to);
    }

    // ── Purchase Orders ───────────────────────────────────────────────────────

    public function listOrders(array $filters = []): LengthAwarePaginator
    {
        return $this->pos->list($filters);
    }

    public function getOrder(int $id)
    {
        return $this->pos->findOrFail($id);
    }

    public function createOrder(array $data, int $companyId): PurchaseOrder
    {
        return DB::transaction(function () use ($data, $companyId) {
            $po = $this->pos->create([
                'company_id' => $companyId,
                'vendor_id'  => $data['vendor_id'],
                'date'       => $data['date'],
                'status'     => 'draft',
                'currency'   => $this->currencies->resolve($data['currency'] ?? null, null, $companyId)['currency'],
                'total'      => 0,
                'notes'      => $data['notes'] ?? null,
            ]);

            $lines = $this->taxes->addTo(array_map(
                fn (array $line) => $line + ['total' => $line['qty'] * $line['unit_cost']], $data['lines'],
            ), $companyId);

            foreach ($lines as $line) {
                PurchaseOrderLine::create([
                    'company_id'        => $companyId,
                    'purchase_order_id' => $po->id,
                    'product_id'        => $line['product_id'],
                    'qty'               => $line['qty'],
                    'unit_cost'         => $line['unit_cost'],
                    'total'             => $line['total'],
                    'tax_rate'          => $line['tax_rate'],
                    'tax'               => $line['tax'],
                ]);
            }

            $tax = array_sum(array_column($lines, 'tax'));
            $po->update(['tax' => $tax, 'total' => array_sum(array_column($lines, 'total')) + $tax]);

            return $this->pos->findOrFail($po->id);
        });
    }

    public function updateOrder(int $id, array $data): PurchaseOrder
    {
        $po = $this->pos->findOrFail($id);

        if ($po->status !== 'draft') {
            throw ValidationException::withMessages(['status' => __('Only draft purchase orders can be edited.')]);
        }

        return $this->pos->update($po, $data);
    }

    public function deleteOrder(int $id): void
    {
        $po = $this->pos->findOrFail($id);

        if ($po->status !== 'draft') {
            throw ValidationException::withMessages(['status' => __('Only draft purchase orders can be deleted.')]);
        }

        $this->pos->delete($po);
    }

    public function sendOrder(int $id): PurchaseOrder
    {
        $po = $this->pos->findOrFail($id);

        if ($po->status !== 'draft') {
            throw ValidationException::withMessages(['status' => __('Only draft purchase orders can be sent.')]);
        }

        return $this->pos->update($po, ['status' => 'sent']);
    }

    // ── GRNs ──────────────────────────────────────────────────────────────────

    public function listGrns(array $filters = []): LengthAwarePaginator
    {
        return $this->grns->list($filters);
    }

    public function getGrn(int $id)
    {
        return $this->grns->findOrFail($id);
    }

    public function createGrn(array $data, int $companyId): GoodsReceivedNote
    {
        $po = $this->pos->findOrFail($data['purchase_order_id']);
        if (! in_array($po->status, ['sent', 'partially_received'], true)) {
            throw ValidationException::withMessages([
                'purchase_order_id' => __('Goods can only be received against a purchase order that has been sent and is not fully received.'),
            ]);
        }

        $rate = $this->currencies->resolve($po->currency, $data['exchange_rate'] ?? null, $companyId)['exchange_rate'];

        return DB::transaction(function () use ($data, $companyId, $rate) {
            $grn = $this->grns->create([
                'company_id'        => $companyId,
                'purchase_order_id' => $data['purchase_order_id'],
                'warehouse_id'      => $data['warehouse_id'],
                'date'              => $data['date'],
                'due_date'          => $data['due_date'] ?? null,
                'status'            => 'draft',
                'exchange_rate'     => $rate,
                'notes'             => $data['notes'] ?? null,
            ]);

            // Build qty_ordered map from the PO lines
            $po = PurchaseOrder::with('lines')->findOrFail($data['purchase_order_id']);
            $ordered = $po->lines->keyBy('product_id');

            // VAT follows the order unless the vendor charged another rate.
            $lines = $this->taxes->addTo(array_map(fn (array $line) => [
                'total'    => $line['qty_received'] * $line['unit_cost'],
                'tax_rate' => $line['tax_rate'] ?? $ordered->get($line['product_id'])?->tax_rate,
            ] + $line, $data['lines']), $companyId);

            foreach ($lines as $line) {
                GrnLine::create([
                    'company_id'   => $companyId,
                    'grn_id'       => $grn->id,
                    'product_id'   => $line['product_id'],
                    'qty_ordered'  => $ordered->get($line['product_id'])?->qty ?? $line['qty_received'],
                    'qty_received' => $line['qty_received'],
                    'unit_cost'    => $line['unit_cost'],
                    'tax_rate'     => $line['tax_rate'],
                    'tax'          => $line['tax'],
                ]);
            }

            return $this->grns->findOrFail($grn->id);
        });
    }

    public function deleteGrn(int $id): void
    {
        $grn = $this->grns->findOrFail($id);

        if ($grn->status !== 'draft') {
            throw ValidationException::withMessages(['status' => __('Only draft GRNs can be deleted.')]);
        }

        $this->grns->delete($grn);
    }

    public function confirmGrn(int $id, int $companyId): GoodsReceivedNote
    {
        return DB::transaction(function () use ($id, $companyId) {
            $grn = $this->grns->findOrFail($id);

            if ($grn->status === 'confirmed') {
                throw ValidationException::withMessages(['status' => __('GRN is already confirmed.')]);
            }

            // The bill is in the currency of the order. Stock and entries are in the company's.
            $rate    = $grn->exchange_rate;
            $net     = 0;
            $tax     = (int) $grn->lines->sum('tax');
            $baseNet = 0;
            $baseTax = MoneyHelper::convert($tax, $rate);
            $date = $grn->date->toDateString();

            foreach ($grn->lines as $line) {
                $baseCost = MoneyHelper::convert($line->unit_cost, $rate);

                StockMovement::create([
                    'company_id'    => $companyId,
                    'product_id'    => $line->product_id,
                    'warehouse_id'  => $grn->warehouse_id,
                    'type'          => 'in',
                    'qty'           => $line->qty_received,
                    'cost_per_unit' => $baseCost,
                    'date'          => $date,
                ]);

                StockLayer::create([
                    'company_id'    => $companyId,
                    'product_id'    => $line->product_id,
                    'warehouse_id'  => $grn->warehouse_id,
                    'qty_remaining' => $line->qty_received,
                    'cost_per_unit' => $baseCost,
                    'date'          => $date,
                ]);

                $net     += $line->qty_received * $line->unit_cost;
                $baseNet += $line->qty_received * $baseCost;
            }

            $this->grns->update($grn, ['status' => 'confirmed']);

            $this->refreshPurchaseOrderStatus($grn->purchaseOrder);

            $total     = $net + $tax;
            $baseTotal = $baseNet + $baseTax;
            $vendor  = $grn->purchaseOrder->vendor;
            $dueDate = $grn->due_date ?? $grn->date->copy()->addDays($vendor->payment_terms_days);

            // Auto-create vendor bill
            $bill = VendorBill::create([
                'company_id'  => $companyId,
                'vendor_id'   => $vendor->id,
                'grn_id'      => $grn->id,
                'bill_number' => $this->bills->nextBillNumber(),
                'date'        => $date,
                'due_date'    => $dueDate->toDateString(),
                'status'      => 'unpaid',
                'currency'      => $grn->purchaseOrder->currency,
                'exchange_rate' => $rate,
                'base_total'    => $baseTotal,
                'tax'         => $tax,
                'total'       => $total,
                'paid_amount' => 0,
            ]);

            // Increase vendor AP balance
            $vendor->increment('balance', $baseTotal);

            $this->accounting->postAmounts(['1030' => $baseNet, '1060' => $baseTax, '2010' => -$baseTotal], [
                'date'         => $date,
                'reference'    => "GRN-{$grn->id}",
                'description'  => 'Goods received — inventory purchased on account',
                'type'         => 'purchase',
                'source_type'  => 'grn',
                'source_id'    => $grn->id,
                'warehouse_id' => $grn->warehouse_id,
            ], $companyId);

            return $this->grns->findOrFail($grn->id);
        });
    }

    // ── Bills & Payments ─────────────────────────────────────────────────────

    public function listBills(array $filters = []): LengthAwarePaginator
    {
        return $this->bills->list($filters);
    }

    public function getBill(int $id)
    {
        return $this->bills->findOrFail($id);
    }

    /** The Pay button on a bill: a payment voucher for that bill. */
    public function payBill(array $data, int $companyId): Voucher
    {
        $bill = $this->bills->findOrFail($data['vendor_bill_id']);

        return $this->vouchers->create([
            'type'        => 'payment',
            'date'        => $data['date'],
            'amount'      => $data['amount'],
            'currency'    => $bill->currency,
            'exchange_rate' => $data['exchange_rate'] ?? null,
            'method'      => $data['method'] ?? 'bank',
            'reference'   => $data['reference'] ?? null,
            'notes'       => $data['notes'] ?? null,
            'party_type'  => 'vendor',
            'party_id'    => $bill->vendor_id,
            'allocations' => [['document_id' => $bill->id, 'amount' => $data['amount']]],
        ], $companyId);
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    /** Sets a PO to received / partially_received from the quantities on its confirmed GRNs. */
    private function refreshPurchaseOrderStatus(PurchaseOrder $po): void
    {
        $received = GrnLine::whereHas('goodsReceivedNote', fn ($q) => $q
                ->where('purchase_order_id', $po->id)
                ->where('status', 'confirmed'))
            ->selectRaw('product_id, SUM(qty_received) as qty')
            ->groupBy('product_id')
            ->pluck('qty', 'product_id');

        $complete = $po->lines->every(fn ($line) => (int) ($received[$line->product_id] ?? 0) >= $line->qty);

        $this->pos->update($po, ['status' => $complete ? 'received' : 'partially_received']);
    }
}
