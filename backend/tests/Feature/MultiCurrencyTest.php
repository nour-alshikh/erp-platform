<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Modules\Accounting\Models\Currency;
use App\Modules\Accounting\Models\ReturnNote;
use App\Modules\Accounting\Models\Voucher;
use App\Modules\Documents\Models\DocumentFile;
use App\Modules\Documents\Services\DocumentContent;
use App\Modules\HR\Models\Employee;
use App\Modules\Inventory\Models\Product;
use App\Modules\Inventory\Models\StockLayer;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Purchasing\Models\Vendor;
use App\Modules\Purchasing\Models\VendorBill;
use App\Modules\Sales\Models\Customer;
use App\Modules\Sales\Models\Invoice;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\ChecksAccounting;
use Tests\Concerns\CreatesDocuments;
use Tests\TestCase;

/** The seeded company keeps its books in USD. One EUR is worth 1.1 USD unless a test says otherwise. */
class MultiCurrencyTest extends TestCase
{
    use ChecksAccounting, CreatesDocuments, RefreshDatabase;

    protected bool $seed = true;

    protected function setUp(): void
    {
        parent::setUp();
        $this->actAs('admin@erp.test');
        $this->postJson('/api/accounting/currencies', ['code' => 'EUR', 'name' => 'Euro', 'exchange_rate' => 1.1])->assertCreated();
        $this->stockIn();
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    /** Quotation → order → confirmed invoice for one product line. */
    private function sell(Customer $customer, int $price, ?float $rate, int $qty = 1, ?string $currency = 'EUR'): Invoice
    {
        $quotation = $this->postJson('/api/sales/quotations', [
            'customer_id' => $customer->id, 'date' => now()->toDateString(), 'currency' => $currency,
            'lines'       => [['product_id' => $this->product(), 'qty' => $qty, 'unit_price' => $price]],
        ])->assertCreated()->json('data.id');
        $order   = $this->postJson("/api/sales/quotations/$quotation/convert")->assertSuccessful()->json('data.id');
        $invoice = $this->postJson("/api/sales/orders/$order/invoice")->assertSuccessful()->json('data.id');
        $this->postJson("/api/sales/invoices/$invoice/confirm", [
            'warehouse_id' => Warehouse::firstOrFail()->id, 'exchange_rate' => $rate,
        ])->assertOk();

        return Invoice::findOrFail($invoice);
    }

    private function buy(Vendor $vendor, int $qty, int $cost, float $rate, ?float $vat = null): VendorBill
    {
        $line = ['product_id' => $this->product()] + ($vat === null ? [] : ['tax_rate' => $vat]);
        $po   = $this->postJson('/api/purchasing/purchase-orders', [
            'vendor_id' => $vendor->id, 'date' => now()->toDateString(), 'currency' => 'EUR',
            'lines'     => [$line + ['qty' => $qty, 'unit_cost' => $cost]],
        ])->assertCreated()->assertJsonPath('data.currency', 'EUR')->json('data.id');
        $this->postJson("/api/purchasing/purchase-orders/$po/send")->assertOk();
        $grn = $this->postJson('/api/purchasing/grn', [
            'purchase_order_id' => $po, 'warehouse_id' => Warehouse::firstOrFail()->id, 'date' => now()->toDateString(), 'exchange_rate' => $rate,
            'lines'             => [$line + ['qty_received' => $qty, 'unit_cost' => $cost]],
        ])->assertCreated()->json('data.id');
        $this->postJson("/api/purchasing/grn/$grn/confirm")->assertOk();

        return VendorBill::where('grn_id', $grn)->firstOrFail();
    }

    private function voucher(string $partyType, int $partyId, int $amount, ?float $rate, array $allocations = [], ?string $currency = 'EUR')
    {
        return $this->postJson('/api/accounting/vouchers', [
            'type'       => $partyType === 'customer' ? 'receipt' : 'payment', 'date' => now()->toDateString(), 'amount' => $amount,
            'currency'   => $currency, 'exchange_rate' => $rate, 'method' => 'cash', 'cash_account_id' => $this->account('1010'),
            'party_type' => $partyType, 'party_id' => $partyId,
            'allocations' => collect($allocations)->map(fn ($cents, $id) => ['document_id' => $id, 'amount' => $cents])->values()->all(),
        ]);
    }

    /** The balance on the card, the statement, and the ledger accounts must always say the same. */
    private function assertPartyBalance(Customer|Vendor $party, int $expected): void
    {
        $this->assertSame($expected, $party->fresh()->balance);

        $customer = $party instanceof Customer;
        $url      = $customer ? "/api/sales/customers/{$party->id}/statement" : "/api/purchasing/vendors/{$party->id}/statement";
        $this->assertSame($expected, $this->getJson($url)->assertOk()->json('data.closing_balance'));

        $total = (int) $party::query()->sum('balance');
        $this->assertSame($total, $customer
            ? $this->balance('1020') + $this->balance('2020')
            : -$this->balance('2010') - $this->balance('1040'));
        $this->assertJournalsBalanced();
    }

    // ── Sales ─────────────────────────────────────────────────────────────────

    public function test_an_invoice_is_booked_at_its_rate_and_payments_at_another_post_the_difference(): void
    {
        $customer = $this->createCustomer();
        $invoice  = $this->sell($customer, 10000, 1.2);

        $this->assertSame(['EUR', 10000, 12000], [$invoice->currency, $invoice->total, $invoice->base_total]);
        $this->assertPartyBalance($customer, 12000);

        // 40 EUR received at 1.25, while the books have them at 1.20.
        $this->postJson('/api/sales/payments', ['invoice_id' => $invoice->id, 'amount' => 4000, 'exchange_rate' => 1.25])->assertSuccessful();
        $first = Voucher::latest('id')->first();
        $this->assertEntry($first->journal_entry_id, ['1010' => 5000, '1020' => -4800, '4040' => -200]);
        $this->assertSame(200, $this->getJson("/api/accounting/vouchers/{$first->id}")->json('data.exchange_difference'));
        $this->assertPartyBalance($customer, 7200);

        $this->postJson('/api/sales/payments', ['invoice_id' => $invoice->id, 'amount' => 6000, 'exchange_rate' => 1.1])->assertSuccessful();
        $this->assertEntry(Voucher::latest('id')->first()->journal_entry_id, ['1010' => 6600, '1020' => -7200, '5040' => 600]);

        $invoice->refresh();
        $this->assertSame(['paid', 0, 0], [$invoice->status, $invoice->balance_due, $invoice->base_due]);
        $this->assertPartyBalance($customer, 0);

        $this->postJson("/api/accounting/vouchers/{$first->id}/cancel")->assertOk();
        $invoice->refresh();
        $this->assertSame(['partial', 4000, 4800], [$invoice->status, $invoice->balance_due, $invoice->base_due]);
        $this->assertPartyBalance($customer, 4800);
    }

    public function test_an_invoice_without_a_rate_takes_the_rate_of_the_day(): void
    {
        $this->assertSame(11000, $this->sell($this->createCustomer(), 10000, null)->base_total);
    }

    public function test_parts_paid_at_an_awkward_rate_leave_no_cent_behind(): void
    {
        $customer = $this->createCustomer();
        $invoice  = $this->sell($customer, 10001, 1.234567);

        foreach ([3333, 3333, 3334, 1] as $part) {
            $this->voucher('customer', $customer->id, $part, 1.234567, [$invoice->id => $part])->assertCreated();
        }

        $invoice->refresh();
        $this->assertSame(['paid', 0], [$invoice->status, $invoice->base_due]);
        $this->assertPartyBalance($customer, 0);
    }

    public function test_an_advance_used_on_an_invoice_with_another_rate(): void
    {
        $customer = $this->createCustomer();
        $advance  = $this->voucher('customer', $customer->id, 10000, 1.2)->assertCreated()->json('data');
        $this->assertEntry($advance['journal_entry_id'], ['1010' => 12000, '2020' => -12000]);
        $this->assertPartyBalance($customer, -12000);

        $invoice = $this->sell($customer, 10000, 1.1);
        $this->assertPartyBalance($customer, -1000);

        $this->postJson("/api/accounting/vouchers/{$advance['id']}/allocate", [
            'date' => now()->toDateString(), 'allocations' => [['document_id' => $invoice->id, 'amount' => 10000]],
        ])->assertOk()->assertJsonPath('data.unallocated', 0)->assertJsonPath('data.exchange_difference', 1000);
        $this->assertEntry(Voucher::find($advance['id'])->allocations->first()->journal_entry_id, ['2020' => 12000, '1020' => -11000, '4040' => -1000]);
        $this->assertPartyBalance($customer, 0);

        $this->postJson("/api/accounting/vouchers/{$advance['id']}/cancel")->assertOk();
        $this->assertSame([10000, 11000], [$invoice->fresh()->balance_due, $invoice->fresh()->base_due]);
        $this->assertPartyBalance($customer, 11000);
    }

    public function test_a_return_takes_back_what_was_posted_and_is_refunded_at_the_rate_of_the_day(): void
    {
        $customer = $this->createCustomer();
        $invoice  = $this->sell($customer, 5000, 1.2, 2);
        $this->voucher('customer', $customer->id, 10000, 1.2, [$invoice->id => 10000])->assertCreated();

        $note = $this->postJson('/api/sales/returns', [
            'invoice_id' => $invoice->id, 'warehouse_id' => $invoice->warehouse_id, 'date' => now()->toDateString(),
            'lines'      => [['invoice_line_id' => $invoice->lines->first()->id, 'qty' => 1]],
        ])->assertCreated()->assertJsonPath('data.currency', 'EUR')->assertJsonPath('data.base_total', 6000)->json('data');
        $this->assertPartyBalance($customer, -6000);

        // 20 EUR go to another invoice at 1.30, 30 EUR are paid back at 1.25.
        $other = $this->sell($customer, 2000, 1.3);
        $this->postJson("/api/sales/returns/{$note['id']}/allocate", [
            'date' => now()->toDateString(), 'allocations' => [['document_id' => $other->id, 'amount' => 2000]],
        ])->assertSuccessful();
        $this->assertEntry(ReturnNote::find($note['id'])->allocations->first()->journal_entry_id, ['2020' => 2400, '1020' => -2600, '5040' => 200]);
        $this->assertPartyBalance($customer, -3600);

        $this->postJson("/api/sales/returns/{$note['id']}/refund", [
            'date' => now()->toDateString(), 'amount' => 3000, 'method' => 'cash', 'exchange_rate' => 1.25,
        ])->assertSuccessful();
        $refund = Voucher::latest('id')->first();
        $this->assertEntry($refund->journal_entry_id, ['2020' => 3600, '1010' => -3750, '5040' => 150]);
        $this->assertPartyBalance($customer, 0);

        $this->postJson("/api/accounting/vouchers/{$refund->id}/cancel")->assertOk();
        $this->assertSame([3000, 3600], [ReturnNote::find($note['id'])->remaining, ReturnNote::find($note['id'])->remaining_base]);
        $this->assertPartyBalance($customer, -3600);
    }

    public function test_cancelling_an_invoice_and_the_credit_limit_use_the_company_currency(): void
    {
        $customer = $this->createCustomer(['credit_limit' => 11500]);
        $invoice  = $this->sell($customer, 10000, 1.1);
        $this->postJson("/api/sales/invoices/{$invoice->id}/cancel")->assertOk();
        $this->assertPartyBalance($customer, 0);

        $draft = $this->postJson("/api/sales/orders/{$invoice->sales_order_id}/invoice")->assertSuccessful()->json('data.id');
        $this->postJson("/api/sales/invoices/$draft/confirm", ['warehouse_id' => $invoice->warehouse_id, 'exchange_rate' => 1.2])
            ->assertJsonValidationErrors('credit_limit');
        // The refused rate was not saved.
        $this->assertEquals(1.1, Invoice::find($draft)->exchange_rate);
    }

    // ── Purchasing ────────────────────────────────────────────────────────────

    public function test_goods_bought_in_another_currency_enter_stock_in_the_company_currency(): void
    {
        $vendor = $this->createVendor();
        $bill   = $this->buy($vendor, 3, 333, 1.3, 14);

        // 3.33 EUR is 4.329 USD, kept as 4.33. VAT: 14% of 9.99 EUR = 1.40 EUR = 1.82 USD.
        $this->assertSame(433, StockLayer::latest('id')->first()->cost_per_unit);
        $this->assertSame([1139, 1299 + 182], [$bill->total, $bill->base_total]);
        $this->assertSource('grn', $bill->grn_id, [['1030' => 1299, '1060' => 182, '2010' => -1481]]);
        $this->assertPartyBalance($vendor, 1481);

        $this->postJson('/api/purchasing/bill-payments', [
            'vendor_bill_id' => $bill->id, 'amount' => 1139, 'date' => now()->toDateString(), 'method' => 'cash', 'exchange_rate' => 1.4,
        ])->assertSuccessful();
        $this->assertEntry(Voucher::latest('id')->first()->journal_entry_id, ['1010' => -1595, '2010' => 1481, '5040' => 114]);
        $this->assertSame(['paid', 0], [$bill->fresh()->status, $bill->fresh()->base_due]);
        $this->assertPartyBalance($vendor, 0);
    }

    public function test_a_vendor_advance_and_a_debit_note(): void
    {
        $vendor  = $this->createVendor();
        $advance = $this->voucher('vendor', $vendor->id, 5000, 1.0)->assertCreated()->json('data.id');
        $bill    = $this->buy($vendor, 3, 3333, 1.234567);
        $this->postJson("/api/accounting/vouchers/$advance/allocate", [
            'date' => now()->toDateString(), 'allocations' => [['document_id' => $bill->id, 'amount' => 5000]],
        ])->assertOk();
        // 50 EUR on the bill are worth 61.73, but only 50.00 were paid for them.
        $this->assertEntry(Voucher::find($advance)->allocations->first()->journal_entry_id, ['2010' => 6173, '1040' => -5000, '4040' => -1173]);
        $this->assertPartyBalance($vendor, $bill->base_total - 6173);

        $grnLine = $bill->goodsReceivedNote->lines->first();
        $this->postJson('/api/purchasing/returns', [
            'grn_id' => $bill->grn_id, 'date' => now()->toDateString(), 'lines' => [['grn_line_id' => $grnLine->id, 'qty' => 3]],
        ])->assertCreated();
        $this->assertSame([0, 0], [$bill->fresh()->balance_due, $bill->fresh()->base_due]);
        $this->assertPartyBalance($vendor, $vendor->fresh()->balance);
    }

    // ── Rules ─────────────────────────────────────────────────────────────────

    public function test_currencies_do_not_mix(): void
    {
        $customer = $this->createCustomer();
        $euro     = $this->sell($customer, 1000, 1.2);
        $dollar   = $this->sell($customer, 1000, null, 1, 'USD');
        $this->assertNull($dollar->currency); // the company's own

        $this->voucher('customer', $customer->id, 2000, null, [$euro->id => 1000, $dollar->id => 1000])->assertJsonValidationErrors('allocations');
        $this->voucher('customer', $customer->id, 1000, null, [$euro->id => 1000], null)->assertJsonValidationErrors('allocations');
        $this->voucher('employee', Employee::firstOrFail()->id, 1000, null)->assertJsonValidationErrors('currency');
        $this->voucher('customer', $customer->id, 1000, null, [], 'GBP')->assertJsonValidationErrors('currency');
        $this->voucher('customer', $customer->id, 1000, 0)->assertJsonValidationErrors('exchange_rate');
        $this->assertPartyBalance($customer, 2200);
    }

    public function test_a_voucher_without_a_party_is_posted_in_the_company_currency(): void
    {
        $id = $this->postJson('/api/accounting/vouchers', [
            'type' => 'payment', 'date' => now()->toDateString(), 'amount' => 1000, 'currency' => 'EUR', 'exchange_rate' => 1.5, 'method' => 'cash',
            'cash_account_id' => $this->account('1010'), 'counter_account_id' => $this->account('5030'),
        ])->assertCreated()->assertJsonPath('data.base_amount', 1500)->json('data.journal_entry_id');

        $this->assertEntry($id, ['5030' => 1500, '1010' => -1500]);
    }

    public function test_managing_currencies(): void
    {
        $id = Currency::where('code', 'EUR')->value('id');

        $this->postJson('/api/accounting/currencies', ['code' => 'EUR', 'name' => 'Again', 'exchange_rate' => 2])->assertJsonValidationErrors('code');
        $this->postJson('/api/accounting/currencies', ['code' => 'USD', 'name' => 'Dollar', 'exchange_rate' => 2])->assertJsonValidationErrors('code');
        $this->putJson("/api/accounting/currencies/$id", ['name' => 'Euro', 'exchange_rate' => 1.15])->assertOk()->assertJsonPath('data.exchange_rate', 1.15);
        $this->putJson("/api/accounting/currencies/$id", ['name' => 'Euro', 'exchange_rate' => -1])->assertJsonValidationErrors('exchange_rate');

        // The company cannot rename its own currency to one it uses as a foreign one.
        $company = ['name' => 'X', 'fiscal_year_start_month' => 1];
        $this->putJson('/api/settings/company', $company + ['currency' => 'EUR'])->assertJsonValidationErrors('currency');
        $this->putJson('/api/settings/company', $company + ['currency' => 'EGP'])->assertOk();
        $this->assertSame('EGP', Currency::where('is_base', true)->value('code'));

        // What is owed in a deleted currency can still be paid.
        $customer = $this->createCustomer();
        $invoice  = $this->sell($customer, 1000, 1.2);
        $this->deleteJson("/api/accounting/currencies/$id")->assertNoContent();
        $this->getJson('/api/accounting/currencies')->assertOk()->assertJsonCount(0, 'data');
        $this->voucher('customer', $customer->id, 1000, 1.2, [$invoice->id => 1000])->assertCreated();
    }

    public function test_currencies_of_another_company_are_out_of_reach(): void
    {
        $other = Company::create(['name' => 'Other', 'currency' => 'EGP']);
        $id    = Currency::create(['company_id' => $other->id, 'code' => 'GBP', 'name' => 'Pound', 'exchange_rate' => 60])->id;

        $this->putJson("/api/accounting/currencies/$id", ['name' => 'Mine', 'exchange_rate' => 1])->assertNotFound();
        $this->voucher('customer', $this->createCustomer()->id, 1000, null, [], 'GBP')->assertJsonValidationErrors('currency');
    }

    // ── Reports ───────────────────────────────────────────────────────────────

    public function test_reports_add_up_in_the_company_currency(): void
    {
        $before  = $this->getJson('/api/reports/ar-aging')->json('data.total');
        $invoice = $this->sell($this->createCustomer(['name' => 'Euro client']), 100000, 1.2);

        $aging = $this->getJson('/api/reports/ar-aging')->assertOk()->json('data');
        $this->assertSame($before + 120000, $aging['total']);
        $row = collect($aging['rows'])->firstWhere('invoice_number', $invoice->invoice_number);
        $this->assertSame([120000, 'EUR', 100000], [$row['balance_due'], $row['currency'], $row['currency_due']]);

        $kpis = $this->getJson('/api/reports/kpis')->assertOk()->json('data');
        $this->assertSame($aging['total'], $kpis['outstanding_ar']);
        $trend = $this->getJson('/api/reports/revenue-trend')->assertOk()->json('data');
        $this->assertCount(12, $trend);
        $this->assertGreaterThan(0, $kpis['expenses_mtd']);
        $this->assertSame(['month' => now()->format('Y-m'), 'revenue' => $kpis['revenue_mtd'], 'expenses' => $kpis['expenses_mtd']], $trend[11]);
        $this->assertSame(['customer' => 'Euro client', 'revenue' => 120000], $this->getJson('/api/reports/top-customers')->json('data.0'));

        $export = $this->get('/api/exports/invoices?format=csv')->assertOk();
        $csv    = $export->streamedContent();
        $this->assertStringContainsString('EUR', $csv);
        $this->assertStringContainsString('1200', $csv);
    }

    public function test_a_printed_invoice_shows_its_currency_and_rate(): void
    {
        $invoice = $this->sell($this->createCustomer(), 10000, 1.2);
        $file    = DocumentFile::create(['company_id' => $invoice->company_id, 'type' => 'invoice', 'source_id' => $invoice->id, 'user_id' => auth()->id(), 'locale' => 'en', 'status' => 'pending']);
        $content = app(DocumentContent::class)->of($file, Company::findOrFail($invoice->company_id));

        $this->assertContains(['Exchange rate', '1 EUR = 1.2 USD'], $content['details']);
        $this->assertContains(['Total', '100.00 EUR', true], $content['totals']);
        $this->assertStringContainsString('EUR', $content['words']);
    }
}
