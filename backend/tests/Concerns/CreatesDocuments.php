<?php

namespace Tests\Concerns;

use App\Modules\Inventory\Models\Product;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Purchasing\Models\Vendor;
use App\Modules\Purchasing\Models\VendorBill;
use App\Modules\Sales\Models\Customer;
use App\Modules\Sales\Models\Invoice;
use Illuminate\Support\Facades\DB;

/** Builds invoices and vendor bills through the API, the way a user does. */
trait CreatesDocuments
{
    protected function createVendor(array $data = []): Vendor
    {
        return Vendor::create($data + ['name' => 'Test Vendor']);
    }

    protected function createCustomer(array $data = []): Customer
    {
        return Customer::create($data + ['name' => 'Test Customer']);
    }

    /** PO → send → GRN → confirm, through the API. */
    protected function receiveGoods(Vendor $vendor, string $date, ?string $dueDate = null): VendorBill
    {
        $productId = Product::firstOrFail()->id;

        $poId = $this->postJson('/api/purchasing/purchase-orders', [
            'vendor_id' => $vendor->id,
            'date'      => $date,
            'lines'     => [['product_id' => $productId, 'qty' => 10, 'unit_cost' => 5000]],
        ])->assertCreated()->json('data.id');
        $this->postJson("/api/purchasing/purchase-orders/$poId/send")->assertOk();

        $grnId = $this->postJson('/api/purchasing/grn', [
            'purchase_order_id' => $poId,
            'warehouse_id'      => Warehouse::firstOrFail()->id,
            'date'              => $date,
            'due_date'          => $dueDate,
            'lines'             => [['product_id' => $productId, 'qty_received' => 10, 'unit_cost' => 5000]],
        ])->assertCreated()->json('data.id');
        $this->postJson("/api/purchasing/grn/$grnId/confirm")->assertOk();

        return VendorBill::where('grn_id', $grnId)->firstOrFail();
    }

    protected function stockIn(): void
    {
        $this->receiveGoods($this->createVendor(), now()->toDateString());
    }

    /** Quotation → order → draft invoice, through the API. */
    protected function createInvoice(Customer $customer, int $total = 9000): Invoice
    {
        $quotationId = $this->postJson('/api/sales/quotations', [
            'customer_id' => $customer->id,
            'date'        => now()->toDateString(),
            'lines'       => [['product_id' => Product::firstOrFail()->id, 'qty' => 1, 'unit_price' => $total]],
        ])->assertCreated()->json('data.id');
        $orderId   = $this->postJson("/api/sales/quotations/$quotationId/convert")->assertSuccessful()->json('data.id');
        $invoiceId = $this->postJson("/api/sales/orders/$orderId/invoice")->assertSuccessful()->json('data.id');

        return Invoice::findOrFail($invoiceId);
    }

    protected function confirmInvoice(Invoice $invoice, ?string $dueDate = null)
    {
        return $this->postJson("/api/sales/invoices/{$invoice->id}/confirm", [
            'warehouse_id' => Warehouse::firstOrFail()->id,
            'due_date'     => $dueDate,
        ]);
    }

    protected function assertJournalsBalanced(): void
    {
        $entries = DB::table('journal_lines')
            ->selectRaw('journal_entry_id, SUM(debit) as debit, SUM(credit) as credit')
            ->groupBy('journal_entry_id')
            ->get();

        $this->assertNotEmpty($entries);
        foreach ($entries as $entry) {
            $this->assertSame((int) $entry->debit, (int) $entry->credit);
        }
    }

    protected function product(): int
    {
        return Product::firstOrFail()->id;
    }

    protected function onHand(?int $warehouseId = null): int
    {
        return Product::firstOrFail()->currentStock($warehouseId ?? Warehouse::firstOrFail()->id);
    }

    protected function stock(string $direction, array $data, int $status = 201): ?array
    {
        return $this->postJson("/api/inventory/stock/$direction", $data + [
            'product_id' => $this->product(), 'warehouse_id' => Warehouse::firstOrFail()->id,
        ])->assertStatus($status)->json('data');
    }

    protected function openSession(int $float): int
    {
        return $this->postJson('/api/pos/sessions/open', ['opening_float' => $float, 'warehouse_id' => Warehouse::firstOrFail()->id])
            ->assertCreated()->json('data.id');
    }

    protected function sell(int $session, int $qty, int $price, array $payments)
    {
        return $this->postJson('/api/pos/transactions', [
            'pos_session_id' => $session,
            'lines'          => [['product_id' => $this->product(), 'qty' => $qty, 'unit_price' => $price]],
            'payments'       => $payments,
        ]);
    }

    protected function expectedCash(): int
    {
        return $this->getJson('/api/pos/sessions/current')->json('data.expected_cash');
    }
}
