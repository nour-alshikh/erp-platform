<?php

namespace App\Modules\Accounting\Repositories;

use App\Modules\Accounting\Repositories\Interfaces\OpeningBalanceRepositoryInterface;
use App\Modules\Inventory\Models\Product;
use App\Modules\Inventory\Models\StockLayer;
use App\Modules\Inventory\Models\StockMovement;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Purchasing\Models\Vendor;
use App\Modules\Purchasing\Models\VendorBill;
use App\Modules\Sales\Models\Customer;
use App\Modules\Sales\Models\Invoice;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Collection;

/** Saves the documents and stock that a company already had on the day it started using the system. */
class OpeningBalanceRepository implements OpeningBalanceRepositoryInterface
{
    public function customers(): Collection
    {
        return Customer::orderBy('name')->get();
    }

    public function vendors(): Collection
    {
        return Vendor::orderBy('name')->get();
    }

    public function products(): Collection
    {
        return Product::orderBy('name')->get();
    }

    public function warehouses(): Collection
    {
        return Warehouse::orderBy('name')->get();
    }

    public function addInvoice(int $companyId, array $data): void
    {
        $customer = Customer::lockForUpdate()->findOrFail($data['party_id']);

        Invoice::create([
            'customer_id'    => $customer->id,
            'invoice_number' => $data['number'],
            'subtotal'       => $data['amount'],
            'tax'            => 0,
        ] + $this->document($companyId, $customer, $data));

        $customer->increment('balance', $data['amount']);
    }

    public function addBill(int $companyId, array $data): void
    {
        $vendor = Vendor::lockForUpdate()->findOrFail($data['party_id']);

        VendorBill::create([
            'vendor_id'   => $vendor->id,
            'bill_number' => $data['number'],
        ] + $this->document($companyId, $vendor, $data));

        $vendor->increment('balance', $data['amount']);
    }

    public function addStock(int $companyId, string $date, array $data): void
    {
        $common = [
            'company_id'    => $companyId,
            'product_id'    => $data['product_id'],
            'warehouse_id'  => $data['warehouse_id'],
            'cost_per_unit' => $data['unit_cost'],
            'date'          => $date,
        ];

        StockMovement::create($common + ['type' => 'in', 'qty' => $data['qty']]);
        StockLayer::create($common + ['qty_remaining' => $data['qty']]);
    }

    private function document(int $companyId, Model $party, array $data): array
    {
        return [
            'company_id'  => $companyId,
            'date'        => $data['date'],
            'due_date'    => $data['due_date'] ?? Carbon::parse($data['date'])->addDays($party->payment_terms_days)->toDateString(),
            'status'      => 'unpaid',
            'is_opening'  => true,
            'total'       => $data['amount'],
            'paid_amount' => 0,
        ];
    }
}
