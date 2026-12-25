<?php

namespace Tests\Feature;

use App\Helpers\MoneyHelper;
use App\Modules\Accounting\Models\ReturnNote;
use App\Modules\Inventory\Models\Product;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Purchasing\Models\GrnLine;
use App\Modules\Purchasing\Models\VendorBill;
use App\Modules\Sales\Models\Invoice;
use App\Modules\Sales\Models\InvoiceLine;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Tests\Concerns\ChecksAccounting;
use Tests\Concerns\CreatesDocuments;
use Tests\TestCase;

class VatAndCreditLimitTest extends TestCase
{
    use ChecksAccounting, CreatesDocuments, RefreshDatabase;

    protected string $seeder = DatabaseSeeder::class;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutMiddleware(ThrottleRequests::class);
        $this->actAs('admin@erp.test');
    }

    // ── VAT ───────────────────────────────────────────────────────────────────

    public function test_percent_rounds_half_up_to_whole_cents(): void
    {
        $this->assertSame([14, 15, 1, 0, 0], [
            MoneyHelper::percent(100, 14), MoneyHelper::percent(104, 14), MoneyHelper::percent(5, 10),
            MoneyHelper::percent(4, 10), MoneyHelper::percent(9999, 0),
        ]);
    }

    public function test_vat_goes_from_the_quotation_to_the_invoice_and_its_return(): void
    {
        $this->stockIn();
        $this->taxRate(14);
        $customer = $this->createCustomer();
        $invoice  = $this->createInvoice($customer, 9001);

        $this->assertSame([9001, 1260, 10261], [$invoice->subtotal, $invoice->tax, $invoice->total]);
        $this->confirmInvoice($invoice)->assertOk();
        $this->assertSource('invoice', $invoice->id, [
            ['1020' => 10261, '4010' => -9001, '2050' => -1260],
            ['5010' => 5000, '1030' => -5000],
        ]);
        $this->assertSame(10261, $customer->fresh()->balance);

        $note = $this->postJson('/api/sales/returns', [
            'invoice_id' => $invoice->id, 'date' => now()->toDateString(), 'warehouse_id' => Warehouse::firstOrFail()->id,
            'lines' => [['invoice_line_id' => InvoiceLine::where('invoice_id', $invoice->id)->firstOrFail()->id, 'qty' => 1]],
        ])->assertCreated()->json('data');
        $this->assertSame([1260, 10261], [$note['tax'], $note['total']]);
        $this->assertEntry($note['journal_entry_id'], ['4030' => 9001, '2050' => 1260, '1020' => -10261, '1030' => 5000, '5010' => -5000]);
        $this->assertSame(0, $customer->fresh()->balance);
    }

    public function test_a_product_rate_wins_over_the_company_rate_and_zero_means_exempt(): void
    {
        $this->taxRate(14);
        $customer = $this->createCustomer();

        Product::whereKey($this->product())->update(['tax_rate' => 5]);
        $this->assertSame(500, $this->createInvoice($customer, 10000)->tax);
        Product::whereKey($this->product())->update(['tax_rate' => 0]);
        $this->assertSame(0, $this->createInvoice($customer, 10000)->tax);
        Product::whereKey($this->product())->update(['tax_rate' => null]);
        $this->assertSame(1400, $this->createInvoice($customer, 10000)->tax);

        $this->getJson('/api/inventory/products/'.$this->product())->assertOk()
            ->assertJsonPath('data.tax_rate', null)->assertJsonPath('data.effective_tax_rate', 14);
    }

    public function test_vat_on_purchases_and_their_return(): void
    {
        $this->taxRate(14);
        $vendor = $this->createVendor();
        $bill   = $this->receiveGoods($vendor, now()->toDateString()); // 10 × 5000

        $this->assertSame([7000, 57000], [$bill->tax, $bill->total]);
        $this->assertSource('grn', $bill->grn_id, [['1030' => 50000, '1060' => 7000, '2010' => -57000]]);
        $this->assertSame(57000, $vendor->fresh()->balance);

        $note = $this->returnToVendor($bill, 3);
        $this->assertSame([2100, 17100], [$note['tax'], $note['total']]);
        $this->assertEntry($note['journal_entry_id'], ['2010' => 17100, '1030' => -15000, '1060' => -2100]);
    }

    public function test_a_vendor_can_charge_another_rate(): void
    {
        $this->taxRate(14);
        $po = $this->postJson('/api/purchasing/purchase-orders', [
            'vendor_id' => $this->createVendor()->id, 'date' => now()->toDateString(),
            'lines'     => [['product_id' => $this->product(), 'qty' => 2, 'unit_cost' => 1000, 'tax_rate' => 0]],
        ])->assertCreated()->assertJsonPath('data.tax', 0)->json('data');
        $this->postJson("/api/purchasing/purchase-orders/{$po['id']}/send")->assertOk();

        $receive = fn (array $line) => VendorBill::where('grn_id', tap($this->postJson('/api/purchasing/grn', [
            'purchase_order_id' => $po['id'], 'warehouse_id' => Warehouse::firstOrFail()->id, 'date' => now()->toDateString(),
            'lines' => [$line + ['product_id' => $this->product(), 'qty_received' => 1, 'unit_cost' => 1000]],
        ])->assertCreated()->json('data.id'), fn (int $id) => $this->postJson("/api/purchasing/grn/$id/confirm")->assertOk()))->firstOrFail();

        $this->assertSame(1000, $receive([])->total, 'The rate of the order');
        $this->assertSame(1050, $receive(['tax_rate' => 5])->total);
    }

    public function test_vat_return_agrees_with_the_ledger(): void
    {
        $this->taxRate(14);
        $bill = $this->receiveGoods($this->createVendor(), now()->toDateString()); // 50000 + 7000
        $this->returnToVendor($bill, 1);                                           // 5000 + 700
        $this->confirmInvoice($this->createInvoice($this->createCustomer(), 9000))->assertOk(); // 9000 + 1260
        $cancelled = $this->createInvoice($this->createCustomer(), 2000);
        $this->confirmInvoice($cancelled)->assertOk();
        $this->postJson("/api/sales/invoices/{$cancelled->id}/cancel")->assertOk();
        $session = $this->openSession(0);
        $sale    = $this->sell($session, 2, 1000, [['method' => 'card', 'amount' => 2280]])->assertCreated()->json('data');
        $this->postJson('/api/pos/returns', [
            'pos_transaction_id' => $sale['id'], 'method' => 'card',
            'lines' => [['pos_transaction_line_id' => $sale['lines'][0]['id'], 'qty' => 1]],
        ])->assertCreated();
        // Paying some of it to the tax authority changes the account, not the return.
        $this->postJson('/api/accounting/vouchers', [
            'type' => 'payment', 'amount' => 300, 'date' => now()->toDateString(), 'method' => 'cash', 'cash_account_id' => $this->account('1010'), 'counter_account_id' => $this->account('2050'),
        ])->assertCreated();

        $today  = now()->toDateString();
        $report = $this->getJson("/api/reports/vat-return?from=$today&to=$today")->assertOk()->json('data');
        $this->assertSame([10000, 1400], [$report['sales']['net'], $report['sales']['tax']]);
        $this->assertSame([45000, 6300], [$report['purchases']['net'], $report['purchases']['tax']]);
        $this->assertSame(1400 - 6300, $report['payable']);
        $this->assertSame(['vat_payable' => -300, 'vat_receivable' => 0], $report['other']);
        $this->assertSame([9000, 2000, 0, -1000, 0], array_column($report['sales']['rows'], 'net'));

        $this->assertSame(-(1400 - 300), $this->balance('2050'));
        $this->assertSame(6300, $this->balance('1060'));
        $this->assertSame(0, ReturnNote::where('tax', '<', 0)->count());
        $this->assertJournalsBalanced();

        $before = now()->subDay()->toDateString();
        $this->getJson("/api/reports/vat-return?from=$before&to=$before")->assertJsonPath('data.payable', 0);
    }

    // ── Credit limit ──────────────────────────────────────────────────────────

    public function test_an_invoice_over_the_credit_limit_is_refused(): void
    {
        $this->stockIn();
        $customer = $this->createCustomer(['credit_limit' => 15000]);
        $this->confirmInvoice($this->createInvoice($customer, 9000))->assertOk();

        $over = $this->createInvoice($customer, 6001);
        $this->confirmInvoice($over)->assertJsonValidationErrors('credit_limit');
        $this->assertSame(['draft', 9000, 9], [$over->fresh()->status, $customer->fresh()->balance, $this->onHand()]);

        $this->confirmInvoice($this->createInvoice($customer, 6000))->assertOk(); // exactly the limit
        $this->confirmInvoice($this->createInvoice($this->createCustomer(), 99999999))->assertOk(); // 0 = no limit
    }

    public function test_only_the_permission_allows_going_over_the_limit(): void
    {
        $this->stockIn();
        $invoice = $this->createInvoice($this->createCustomer(['credit_limit' => 100]), 9000);
        $confirm = fn () => $this->postJson("/api/sales/invoices/{$invoice->id}/confirm", [
            'warehouse_id' => Warehouse::firstOrFail()->id, 'override_credit_limit' => true,
        ]);

        $user = $this->actAs('accountant@erp.test');
        $user->givePermissionTo(['view-sales', 'edit-sales', 'create-sales', 'manage-invoices']);
        $confirm()->assertStatus(422)->assertJsonValidationErrors('credit_limit');

        $this->actAs('admin@erp.test');
        $this->confirmInvoice($invoice)->assertJsonValidationErrors('credit_limit'); // allowed, but did not ask
        $confirm()->assertOk();
        $this->assertSame('unpaid', Invoice::findOrFail($invoice->id)->status);
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    /** Through the API, then signs in again: the signed-in user keeps the company it was loaded with. */
    private function taxRate(float $rate): void
    {
        $company = $this->getJson('/api/settings/company')->assertOk()->json('data');
        $this->putJson('/api/settings/company', ['tax_rate' => $rate] + array_intersect_key($company, array_flip([
            'name', 'address', 'tax_number', 'currency', 'fiscal_year_start_month',
        ])))->assertOk()->assertJsonPath('data.tax_rate', (int) $rate);
        $this->actAs('admin@erp.test');
    }

    private function returnToVendor(VendorBill $bill, int $qty): array
    {
        return $this->postJson('/api/purchasing/returns', [
            'grn_id' => $bill->grn_id, 'date' => now()->toDateString(),
            'lines' => [['grn_line_id' => GrnLine::where('grn_id', $bill->grn_id)->firstOrFail()->id, 'qty' => $qty]],
        ])->assertCreated()->json('data');
    }
}
