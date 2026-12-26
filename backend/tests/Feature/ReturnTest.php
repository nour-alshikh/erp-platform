<?php

namespace Tests\Feature;

use App\Modules\Inventory\Models\StockLayer;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Purchasing\Models\GrnLine;
use App\Modules\Purchasing\Models\Vendor;
use App\Modules\Purchasing\Models\VendorBill;
use App\Modules\Sales\Models\Customer;
use App\Modules\Sales\Models\Invoice;
use App\Modules\Sales\Models\InvoiceLine;
use App\Modules\Sales\Models\SalesOrder;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Tests\Concerns\ChecksAccounting;
use Tests\Concerns\CreatesDocuments;
use Tests\TestCase;

class ReturnTest extends TestCase
{
    use ChecksAccounting, CreatesDocuments, RefreshDatabase;

    protected string $seeder = DatabaseSeeder::class;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutMiddleware(ThrottleRequests::class);
        $this->actAs('admin@erp.test');
    }

    // ── Sales returns ─────────────────────────────────────────────────────────

    public function test_credit_note_on_an_unpaid_invoice_reduces_what_the_customer_owes(): void
    {
        $customer = $this->createCustomer();
        $invoice  = $this->mixedCostInvoice($customer); // 3 units for 10000, costing 500 + 500 + 600

        $first = $this->returnGoods($invoice, 1)->assertCreated()->json('data');
        $this->assertSame('CN-'.now()->year.'-0001', $first['number']);
        $this->assertSame([3333, 3333, 0], [$first['total'], $first['applied_amount'], $first['remaining']]);
        $this->assertEntry($first['journal_entry_id'], ['4030' => 3333, '1020' => -3333, '1030' => 533, '5010' => -533]);
        $this->assertSettled($invoice, 'partial', 0, 3333);
        $this->assertSame(6667, $customer->fresh()->balance);

        // The return is a debit on an income account: the monthly trend takes it off the sales.
        $kpis  = $this->getJson('/api/reports/kpis')->assertOk()->json('data');
        $trend = $this->getJson('/api/reports/revenue-trend')->assertOk()->json('data');
        $this->assertSame([$kpis['revenue_mtd'], $kpis['expenses_mtd']], [$trend[11]['revenue'], $trend[11]['expenses']]);

        // The rest: rounding never loses a cent, and stock value goes back to what it was.
        $this->returnGoods($invoice, 3)->assertJsonValidationErrors('lines');
        $this->returnGoods($invoice, 2)->assertCreated()->assertJsonPath('data.total', 6667);
        $this->assertSettled($invoice, 'paid', 0, 10000);
        $this->assertSame(0, $customer->fresh()->balance);
        $this->assertSame([0, 0, 1600, 5], [$this->balance('1020'), $this->balance('5010'), $this->balance('1030'), $this->onHand() + 2]);
        $this->returnGoods($invoice, 1)->assertJsonValidationErrors('lines');
        $this->getJson("/api/sales/invoices/{$invoice->id}")
            ->assertJsonPath('data.lines.0.returned_qty', 3)->assertJsonCount(2, 'data.returns');
        $this->assertBooksAgree($customer);
    }

    public function test_credit_on_a_paid_invoice_is_used_on_another_invoice_and_refunded(): void
    {
        $this->stockIn();
        $customer = $this->createCustomer();
        $paid     = $this->confirmedInvoice($customer, 9000);
        $this->postJson('/api/sales/payments', ['invoice_id' => $paid->id, 'amount' => 5000])->assertCreated();

        $note = $this->returnGoods($paid, 1)->assertCreated()->json('data');
        $this->assertSame([9000, 4000, 5000], [$note['total'], $note['applied_amount'], $note['remaining']]);
        $this->assertEntry($note['journal_entry_id'], ['4030' => 9000, '1020' => -4000, '2020' => -5000, '1030' => 5000, '5010' => -5000]);
        $this->assertSettled($paid, 'paid', 5000, 4000);
        $this->assertSame(-5000, $customer->fresh()->balance);

        $next = $this->confirmedInvoice($customer, 2000);
        $url  = "/api/sales/returns/{$note['id']}";
        $this->getJson("$url/open-documents")->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $next->id);
        $apply = fn (int $amount) => $this->postJson("$url/allocate", [
            'date' => now()->toDateString(), 'allocations' => [['document_id' => $next->id, 'amount' => $amount]],
        ]);
        $apply(5001)->assertJsonValidationErrors('allocations');
        $apply(2000)->assertOk()->assertJsonPath('data.remaining', 3000);
        $this->assertSettled($next, 'paid', 0, 2000);

        $refund = fn (int $amount) => $this->postJson("$url/refund", ['date' => now()->toDateString(), 'amount' => $amount, 'method' => 'cash']);
        $refund(3001)->assertJsonValidationErrors('amount');
        $voucher = $refund(3000)->assertCreated()->json('data');
        $this->assertSame(['payment', 0, $note['number']], [$voucher['type'], $voucher['unallocated'], $voucher['return_note']['number']]);
        $this->assertEntry($voucher['journal_entry_id'], ['2020' => 3000, '1010' => -3000]);
        $this->getJson($url)->assertJsonPath('data.remaining', 0);
        $this->assertSame(0, $customer->fresh()->balance);
        $this->assertBooksAgree($customer);

        // Cancelling the refund gives the credit back.
        $this->postJson("/api/accounting/vouchers/{$voucher['id']}/cancel")->assertOk();
        $this->getJson($url)->assertJsonPath('data.remaining', 3000);
        $this->assertSame([-3000, -3000], [$customer->fresh()->balance, $this->balance('2020')]);
        $this->assertBooksAgree($customer);
    }

    public function test_cancelling_a_receipt_after_a_return_leaves_the_credit_usable_on_the_same_invoice(): void
    {
        $this->stockIn();
        $customer = $this->createCustomer();
        $invoice  = $this->confirmedInvoice($customer, 9000);
        $receipt  = $this->postJson('/api/sales/payments', ['invoice_id' => $invoice->id, 'amount' => 9000])->json('data.id');
        $note     = $this->returnGoods($invoice, 1)->json('data');

        $this->postJson("/api/accounting/vouchers/$receipt/cancel")->assertOk();
        $this->assertSettled($invoice, 'unpaid', 0, 0);
        $this->postJson("/api/sales/returns/{$note['id']}/allocate", [
            'date' => now()->toDateString(), 'allocations' => [['document_id' => $invoice->id, 'amount' => 9000]],
        ])->assertOk();
        $this->assertSettled($invoice, 'paid', 0, 9000);
        $this->assertSame(0, $customer->fresh()->balance);
        $this->assertBooksAgree($customer);
    }

    public function test_returns_that_are_not_allowed_change_nothing(): void
    {
        $this->stockIn();
        $draft     = $this->createInvoice($this->createCustomer());
        $confirmed = $this->confirmedInvoice($this->createCustomer());
        $stock     = $this->onHand();

        $this->returnGoods($draft, 1)->assertJsonValidationErrors('invoice_id');
        $this->returnGoods($confirmed, 1, ['date' => now()->subDay()->toDateString()])->assertJsonValidationErrors('date');
        $this->returnGoods($confirmed, 1, ['lines' => [['invoice_line_id' => $draft->lines()->value('id'), 'qty' => 1]]])->assertJsonValidationErrors('lines');
        $this->returnGoods($confirmed, 1, ['warehouse_id' => 9999])->assertJsonValidationErrors('warehouse_id');

        $this->assertDatabaseCount('return_notes', 0);
        $this->assertSame($stock, $this->onHand());
    }

    // ── Cancelling an invoice ─────────────────────────────────────────────────

    public function test_cancelling_an_invoice_reverses_everything_and_frees_its_order(): void
    {
        $customer = $this->createCustomer();
        $invoice  = $this->mixedCostInvoice($customer);

        $this->postJson("/api/sales/invoices/{$invoice->id}/cancel")->assertOk()
            ->assertJsonPath('data.status', 'cancelled')->assertJsonPath('data.cancelled_on', now()->toDateString());

        $this->assertSource('invoice', $invoice->id, [
            ['1020' => 10000, '4010' => -10000], ['5010' => 1600, '1030' => -1600],
            ['1020' => -10000, '4010' => 10000], ['5010' => -1600, '1030' => 1600],
        ]);
        $this->assertSame([0, 3], [$customer->fresh()->balance, $this->onHand()]);
        $this->assertBooksAgree($customer);
        $this->getJson('/api/reports/ar-aging')->assertJsonPath('data.total', 0);
        $this->assertSame([], $this->getJson('/api/reports/top-customers')->json('data'));

        $this->postJson("/api/sales/invoices/{$invoice->id}/cancel")->assertJsonValidationErrors('status');
        $this->returnGoods($invoice, 1)->assertJsonValidationErrors('invoice_id');
        $this->postJson('/api/sales/payments', ['invoice_id' => $invoice->id, 'amount' => 100])->assertJsonValidationErrors('allocations');

        $this->assertSame('confirmed', SalesOrder::findOrFail($invoice->sales_order_id)->status);
        $again = $this->postJson("/api/sales/orders/{$invoice->sales_order_id}/invoice")->assertSuccessful()->json('data.id');
        $this->confirmInvoice(Invoice::findOrFail($again))->assertOk();
    }

    public function test_an_invoice_with_payments_or_returns_cannot_be_cancelled(): void
    {
        $this->stockIn();
        $customer = $this->createCustomer();
        $cancel   = fn (Invoice $invoice) => $this->postJson("/api/sales/invoices/{$invoice->id}/cancel");

        $cancel($this->createInvoice($customer))->assertJsonValidationErrors('status');

        $paid    = $this->confirmedInvoice($customer);
        $receipt = $this->postJson('/api/sales/payments', ['invoice_id' => $paid->id, 'amount' => 100])->json('data.id');
        $cancel($paid)->assertJsonValidationErrors('status');
        $this->postJson("/api/accounting/vouchers/$receipt/cancel")->assertOk();
        $cancel($paid)->assertOk();

        $returned = $this->confirmedInvoice($customer);
        $this->returnGoods($returned, 1)->assertCreated();
        $cancel($returned)->assertJsonValidationErrors('status');
        $this->assertBooksAgree($customer);
    }

    // ── Purchase returns ──────────────────────────────────────────────────────

    public function test_debit_note_takes_goods_out_at_their_own_cost(): void
    {
        $this->stock('in', ['qty' => 4, 'cost_per_unit' => 100, 'date' => now()->subDays(9)->toDateString()]);
        $vendor = $this->createVendor();
        $bill   = $this->receiveGoods($vendor, now()->toDateString()); // 10 at 5000

        $note = $this->sendBack($bill, 3)->assertCreated()->json('data');
        $this->assertSame(['DN-'.now()->year.'-0001', 15000, 0], [$note['number'], $note['total'], $note['remaining']]);
        $this->assertEntry($note['journal_entry_id'], ['2010' => 15000, '1030' => -15000]);
        $this->assertSettled($bill, 'partial', 0, 15000);
        $this->assertSame([35000, 11], [$vendor->fresh()->balance, $this->onHand()]);
        $this->getJson('/api/reports/ap-aging')->assertJsonPath('data.total', 35000);

        // The older, cheaper goods are not touched, and only what is left of this delivery can go back.
        $this->assertSame(4, (int) StockLayer::where('cost_per_unit', 100)->sum('qty_remaining'));
        $this->sendBack($bill, 8)->assertJsonValidationErrors('lines');
        $this->stock('out', ['qty' => 6]); // 4 old + 2 of this delivery
        $this->sendBack($bill, 6)->assertJsonValidationErrors('lines');
        $this->sendBack($bill, 5)->assertCreated();
        $this->assertSame(0, $this->onHand());
        $this->assertBooksAgree($vendor);
    }

    public function test_debit_note_on_a_paid_bill_is_an_advance_the_vendor_can_pay_back(): void
    {
        $vendor = $this->createVendor();
        $bill   = $this->receiveGoods($vendor, now()->toDateString());
        $this->postJson('/api/purchasing/bill-payments', [
            'vendor_bill_id' => $bill->id, 'amount' => 50000, 'date' => now()->toDateString(), 'method' => 'cash',
        ])->assertCreated();

        $note = $this->sendBack($bill, 2)->assertCreated()->json('data');
        $this->assertEntry($note['journal_entry_id'], ['1040' => 10000, '1030' => -10000]);
        $url = "/api/purchasing/returns/{$note['id']}";

        $next = $this->receiveGoods($vendor, now()->toDateString());
        $this->postJson("$url/allocate", [
            'date' => now()->toDateString(), 'allocations' => [['document_id' => $next->id, 'amount' => 4000]],
        ])->assertOk()->assertJsonPath('data.remaining', 6000);
        $this->assertSettled($next, 'partial', 0, 4000);

        $voucher = $this->postJson("$url/refund", ['date' => now()->toDateString(), 'amount' => 6000, 'method' => 'bank'])
            ->assertCreated()->assertJsonPath('data.type', 'receipt')->json('data');
        $this->assertEntry($voucher['journal_entry_id'], ['1015' => 6000, '1040' => -6000]);
        $this->assertSame([46000, 0], [$vendor->fresh()->balance, $this->balance('1040')]);
        $this->assertBooksAgree($vendor);

        // A debit note is not a sales return.
        $this->getJson("/api/sales/returns/{$note['id']}")->assertNotFound();
    }

    // ── Cashier returns ───────────────────────────────────────────────────────

    public function test_a_return_on_an_old_receipt_is_paid_from_the_open_session(): void
    {
        $this->stock('in', ['qty' => 2, 'cost_per_unit' => 500, 'date' => now()->subDays(2)->toDateString()]);
        $this->stock('in', ['qty' => 5, 'cost_per_unit' => 600]);
        $old  = $this->openSession(1000);
        $sale = $this->sell($old, 3, 2000, [['method' => 'cash', 'amount' => 4500], ['method' => 'card', 'amount' => 1500]])->assertCreated()->json('data');
        $line = fn (int $qty) => ['pos_transaction_id' => $sale['id'], 'lines' => [['pos_transaction_line_id' => $sale['lines'][0]['id'], 'qty' => $qty]]];
        $back = fn (int $qty, string $method = 'cash') => $this->postJson('/api/pos/returns', $line($qty) + ['method' => $method]);
        $this->postJson("/api/pos/sessions/$old/close", ['actual_cash' => 5500])->assertOk();

        $back(1)->assertJsonValidationErrors('session');
        $this->postJson("/api/pos/transactions/{$sale['id']}/void")->assertJsonValidationErrors('status');

        $new = $this->openSession(3000);
        $this->getJson("/api/pos/receipts/{$sale['transaction_number']}")->assertOk()->assertJsonPath('data.id', $sale['id']);
        $back(2)->assertJsonValidationErrors('method');          // 4000 is more than the drawer holds
        $back(1, 'card')->assertJsonValidationErrors('method');  // only 1500 was paid by card

        $return = $back(1)->assertCreated()->json('data');
        $this->assertSame([$new, 2000], [$return['pos_session_id'], $return['total']]);
        $this->assertEntry($return['journal_entry_id'], ['4030' => 2000, '1010' => -2000, '1030' => 533, '5010' => -533]);
        $this->assertSame([1000, 5], [$this->expectedCash(), $this->onHand()]);
        $this->assertDatabaseHas('pos_sessions', ['id' => $old, 'expected_cash' => 5500]);
        $this->getJson("/api/pos/returns?session_id=$new")->assertJsonCount(1, 'data');

        // The drawer gets more cash, so the rest can come back, and stock is worth what it was.
        $this->sell($new, 1, 5000, [['method' => 'cash', 'amount' => 5000]])->assertCreated();
        $back(3)->assertJsonValidationErrors('lines');
        $back(2)->assertCreated();
        $this->assertStockMatchesLedger();
        $this->assertJournalsBalanced();
    }

    public function test_a_sale_with_returns_cannot_be_voided(): void
    {
        $this->stock('in', ['qty' => 5, 'cost_per_unit' => 500]);
        $sale = $this->sell($this->openSession(0), 2, 1000, [['method' => 'cash', 'amount' => 2000]])->json('data');
        $this->postJson('/api/pos/returns', [
            'pos_transaction_id' => $sale['id'], 'method' => 'cash',
            'lines' => [['pos_transaction_line_id' => $sale['lines'][0]['id'], 'qty' => 1]],
        ])->assertCreated();

        $this->postJson("/api/pos/transactions/{$sale['id']}/void")->assertJsonValidationErrors('status');
        $this->assertSame([1000, 4], [$this->expectedCash(), $this->onHand()]);
    }

    public function test_voiding_returns_the_exact_cost(): void
    {
        $this->stock('in', ['qty' => 2, 'cost_per_unit' => 500, 'date' => now()->subDays(2)->toDateString()]);
        $this->stock('in', ['qty' => 5, 'cost_per_unit' => 600]);
        $sale = $this->sell($this->openSession(0), 3, 1000, [['method' => 'cash', 'amount' => 3000]])->json('data.id');

        $this->postJson("/api/pos/transactions/$sale/void")->assertOk();
        $this->assertSame([4000, 0], [$this->balance('1030'), $this->balance('5010')]);
        $this->assertStockMatchesLedger();
    }

    // ── Permissions ───────────────────────────────────────────────────────────

    public function test_only_allowed_roles_can_make_returns(): void
    {
        $user = $this->actAs('admin@erp.test');
        $user->syncRoles(['Purchasing']);
        $this->postJson('/api/sales/returns', [])->assertForbidden();
        $this->postJson('/api/sales/invoices/1/cancel')->assertForbidden();
        $this->postJson('/api/pos/returns', [])->assertForbidden();
        $this->postJson('/api/purchasing/returns', [])->assertUnprocessable();

        $user->syncRoles(['Sales Rep']);
        $this->postJson('/api/purchasing/returns', [])->assertForbidden();
        $this->postJson('/api/pos/returns', [])->assertForbidden(); // the same permission as voiding
        $this->postJson('/api/sales/returns', [])->assertUnprocessable();
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private function confirmedInvoice(Customer $customer, int $total = 9000): Invoice
    {
        $invoice = $this->createInvoice($customer, $total);
        $this->confirmInvoice($invoice)->assertOk();

        return $invoice->fresh();
    }

    /** 3 units sold for 10000 that cost 1600, so neither the price nor the cost divides evenly. */
    private function mixedCostInvoice(Customer $customer): Invoice
    {
        $this->stock('in', ['qty' => 2, 'cost_per_unit' => 500, 'date' => now()->subDays(3)->toDateString()]);
        $this->stock('in', ['qty' => 1, 'cost_per_unit' => 600]);
        $invoice = $this->createInvoice($customer, 10000);
        InvoiceLine::where('invoice_id', $invoice->id)->update(['qty' => 3]);
        $this->confirmInvoice($invoice)->assertOk();

        return $invoice->fresh();
    }

    private function returnGoods(Invoice $invoice, int $qty, array $data = [])
    {
        return $this->postJson('/api/sales/returns', $data + [
            'invoice_id'   => $invoice->id,
            'warehouse_id' => Warehouse::firstOrFail()->id,
            'date'         => now()->toDateString(),
            'lines'        => [['invoice_line_id' => $invoice->lines()->value('id'), 'qty' => $qty]],
        ]);
    }

    private function sendBack(VendorBill $bill, int $qty)
    {
        return $this->postJson('/api/purchasing/returns', [
            'grn_id' => $bill->grn_id,
            'date'   => now()->toDateString(),
            'lines'  => [['grn_line_id' => GrnLine::where('grn_id', $bill->grn_id)->value('id'), 'qty' => $qty]],
        ]);
    }

    private function assertSettled(Invoice|VendorBill $document, string $status, int $paid, int $credited): void
    {
        $document = $document->fresh();
        $this->assertSame([$status, $paid, $credited], [$document->status, $document->paid_amount, $document->credited_amount]);
    }

    /** The statement, the stored balance, the ledger and the stock all say the same thing. */
    private function assertBooksAgree(Customer|Vendor $party): void
    {
        [$url, $settles, $advance, $sign] = $party instanceof Customer
            ? ["/api/sales/customers/{$party->id}/statement", '1020', '2020', 1]
            : ["/api/purchasing/vendors/{$party->id}/statement", '2010', '1040', -1];
        $balance = $party->fresh()->balance;

        $this->assertSame($balance, $this->getJson($url)->assertOk()->json('data.closing_balance'));
        $others = $party::query()->whereKeyNot($party->id)->sum('balance');
        $this->assertSame($balance + (int) $others, $sign * ($this->balance($settles) + $this->balance($advance)));
        $this->assertStockMatchesLedger();
        $this->assertJournalsBalanced();
    }

    private function assertStockMatchesLedger(): void
    {
        $value = (int) StockLayer::selectRaw('SUM(qty_remaining * cost_per_unit) as value')->value('value');
        $this->assertSame($value, $this->balance('1030'));
    }
}
