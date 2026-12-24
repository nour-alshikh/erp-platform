<?php

namespace Tests\Feature;

use App\Models\User;
use App\Modules\Inventory\Models\Product;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Purchasing\Models\Vendor;
use App\Modules\Purchasing\Models\VendorBill;
use App\Modules\Sales\Models\Customer;
use App\Modules\Sales\Models\Invoice;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PaymentTermsTest extends TestCase
{
    use RefreshDatabase;

    protected string $seeder = DatabaseSeeder::class;

    protected function setUp(): void
    {
        parent::setUp();
        Sanctum::actingAs(User::where('email', 'admin@erp.test')->firstOrFail());
    }

    // ── Vendors ───────────────────────────────────────────────────────────────

    public function test_vendor_bill_is_due_after_the_vendor_terms(): void
    {
        $bill = $this->receiveGoods($this->createVendor(['payment_terms_days' => 45]), '2026-01-10');

        $this->assertSame('2026-02-24', $bill->due_date->toDateString());
        $this->getJson("/api/purchasing/bills/{$bill->id}")->assertOk()->assertJsonPath('data.due_date', '2026-02-24');
        $this->assertJournalsBalanced();
    }

    public function test_due_date_entered_on_the_grn_overrides_the_vendor_terms(): void
    {
        $bill = $this->receiveGoods($this->createVendor(), '2026-01-10', '2026-01-20');

        $this->assertSame('2026-01-20', $bill->due_date->toDateString());
    }

    public function test_grn_due_date_cannot_be_before_the_received_date(): void
    {
        $this->postJson('/api/purchasing/grn', ['date' => '2026-01-10', 'due_date' => '2026-01-09'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('due_date');
    }

    public function test_old_vendor_bill_lands_in_the_right_ap_aging_bucket(): void
    {
        // Received 75 days ago on 30-day terms = 45 days overdue.
        $bill = $this->receiveGoods($this->createVendor(), now()->subDays(75)->toDateString());

        $this->getJson('/api/reports/ap-aging')
            ->assertOk()
            ->assertJsonPath('data.rows.0.bill_number', $bill->bill_number)
            ->assertJsonPath('data.rows.0.days_overdue', 45)
            ->assertJsonPath('data.buckets.31_60', $bill->total)
            ->assertJsonPath('data.buckets.current', 0);
    }

    public function test_ap_aging_uses_the_bill_date_when_there_is_no_due_date(): void
    {
        $bill = $this->receiveGoods($this->createVendor(), now()->subDays(10)->toDateString());
        $bill->update(['due_date' => null]);

        $this->getJson('/api/reports/ap-aging')
            ->assertOk()
            ->assertJsonPath('data.rows.0.days_overdue', 10)
            ->assertJsonPath('data.buckets.1_30', $bill->total);
    }

    // ── Customers ─────────────────────────────────────────────────────────────

    public function test_invoice_is_due_after_the_customer_terms(): void
    {
        $invoice = $this->createInvoice($this->createCustomer(['payment_terms_days' => 15]));

        $this->assertSame(now()->addDays(15)->toDateString(), $invoice->due_date->toDateString());
    }

    public function test_confirming_keeps_the_due_date_unless_another_is_given(): void
    {
        $customer = $this->createCustomer(['payment_terms_days' => 0]);
        $this->stockIn();

        $kept = $this->createInvoice($customer);
        $this->confirmInvoice($kept)->assertOk()->assertJsonPath('data.due_date', now()->toDateString());

        $changed = $this->createInvoice($customer);
        $agreed  = now()->addDays(7)->toDateString();
        $this->confirmInvoice($changed, $agreed)
            ->assertOk()
            ->assertJsonPath('data.due_date', $agreed)
            ->assertJsonPath('data.status', 'unpaid');

        $this->assertJournalsBalanced();
    }

    public function test_confirming_rejects_a_due_date_before_the_invoice_date(): void
    {
        $invoice = $this->createInvoice($this->createCustomer());

        $this->confirmInvoice($invoice, now()->subDay()->toDateString())
            ->assertUnprocessable()
            ->assertJsonValidationErrors('due_date');
        $this->assertSame('draft', $invoice->fresh()->status);
    }

    public function test_terms_default_to_30_days_can_be_edited_and_are_validated(): void
    {
        foreach (['/api/sales/customers', '/api/purchasing/vendors'] as $url) {
            $id = $this->postJson($url, ['name' => 'New'])
                ->assertCreated()
                ->assertJsonPath('data.payment_terms_days', 30)
                ->json('data.id');

            $this->putJson("$url/$id", ['name' => 'New', 'payment_terms_days' => 60])
                ->assertOk()
                ->assertJsonPath('data.payment_terms_days', 60);

            $this->postJson($url, ['name' => 'Bad', 'payment_terms_days' => -1])
                ->assertUnprocessable()
                ->assertJsonValidationErrors('payment_terms_days');
        }
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private function createVendor(array $data = []): Vendor
    {
        return Vendor::create(['name' => 'Test Vendor'] + $data);
    }

    private function createCustomer(array $data = []): Customer
    {
        return Customer::create(['name' => 'Test Customer'] + $data);
    }

    /** PO → send → GRN → confirm, through the API. */
    private function receiveGoods(Vendor $vendor, string $date, ?string $dueDate = null): VendorBill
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

    private function stockIn(): void
    {
        $this->receiveGoods($this->createVendor(), now()->toDateString());
    }

    /** Quotation → order → draft invoice, through the API. */
    private function createInvoice(Customer $customer): Invoice
    {
        $quotationId = $this->postJson('/api/sales/quotations', [
            'customer_id' => $customer->id,
            'date'        => now()->toDateString(),
            'lines'       => [['product_id' => Product::firstOrFail()->id, 'qty' => 1, 'unit_price' => 9000]],
        ])->assertCreated()->json('data.id');
        $orderId   = $this->postJson("/api/sales/quotations/$quotationId/convert")->assertSuccessful()->json('data.id');
        $invoiceId = $this->postJson("/api/sales/orders/$orderId/invoice")->assertSuccessful()->json('data.id');

        return Invoice::findOrFail($invoiceId);
    }

    private function confirmInvoice(Invoice $invoice, ?string $dueDate = null)
    {
        return $this->postJson("/api/sales/invoices/{$invoice->id}/confirm", [
            'warehouse_id' => Warehouse::firstOrFail()->id,
            'due_date'     => $dueDate,
        ]);
    }

    private function assertJournalsBalanced(): void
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
