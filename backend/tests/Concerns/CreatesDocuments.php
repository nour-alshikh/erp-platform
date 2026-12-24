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
        return Vendor::create(['name' => 'Test Vendor'] + $data);
    }

    protected function createCustomer(array $data = []): Customer
    {
        return Customer::create(['name' => 'Test Customer'] + $data);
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
}
