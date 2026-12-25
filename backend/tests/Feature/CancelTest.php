<?php

namespace Tests\Feature;

use App\Models\User;
use App\Modules\HR\Models\Employee;
use App\Modules\Inventory\Models\StockLayer;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Purchasing\Models\GrnLine;
use App\Modules\Purchasing\Models\Vendor;
use App\Modules\Sales\Models\Customer;
use App\Modules\Sales\Models\Invoice;
use App\Modules\Sales\Models\InvoiceLine;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\DB;
use Tests\Concerns\ChecksAccounting;
use Tests\Concerns\CreatesDocuments;
use Tests\TestCase;

/** Cancelling returns and approved payrolls, and moving goods between warehouses, never lose a cent. */
class CancelTest extends TestCase
{
    use ChecksAccounting, CreatesDocuments, RefreshDatabase;

    protected string $seeder = DatabaseSeeder::class;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutMiddleware(ThrottleRequests::class);
        $this->admin = $this->actAs('admin@erp.test');
    }

    // ── Sales returns ─────────────────────────────────────────────────────────

    public function test_cancelling_a_credit_note_undoes_everything_it_did(): void
    {
        $customer = $this->createCustomer();
        $invoice  = $this->mixedCostInvoice($customer);
        $first    = $this->returnGoods($invoice, 1)->assertCreated()->json('data');
        $second   = $this->returnGoods($invoice, 1)->assertCreated()->json('data');

        $this->postJson("/api/sales/returns/{$first['id']}/cancel")->assertOk()
            ->assertJsonPath('data.cancelled_on', now()->toDateString())->assertJsonPath('data.remaining', 0);
        $this->assertSource('credit_note', $first['id'], [
            ['4030' => 3333, '1020' => -3333, '1030' => 533, '5010' => -533],
            ['4030' => -3333, '1020' => 3333, '1030' => -533, '5010' => 533],
        ]);
        $this->assertSame(10000 - $second['total'], $customer->fresh()->balance);
        $this->assertSame([1, $second['total']], [$this->onHand(), $invoice->fresh()->credited_amount]);
        $this->assertBooksAgree($customer);

        $this->postJson("/api/sales/returns/{$first['id']}/cancel")->assertJsonValidationErrors('status');
        $this->getJson("/api/sales/invoices/{$invoice->id}")->assertJsonCount(1, 'data.returns')->assertJsonPath('data.lines.0.returned_qty', 1);

        // The same goods can come back again, and the parts still add up to the whole invoice.
        $this->returnGoods($invoice, 1)->assertCreated();
        $this->returnGoods($invoice, 1)->assertCreated();
        $this->returnGoods($invoice, 1)->assertJsonValidationErrors('lines');
        $this->assertSame([0, 0, 1600], [$customer->fresh()->balance, $this->balance('5010'), $this->balance('1030')]);
        $this->assertBooksAgree($customer);
    }

    public function test_the_credit_of_a_cancelled_note_is_taken_back_from_other_invoices(): void
    {
        $this->stockIn();
        $customer = $this->createCustomer();
        $paid     = $this->confirmedInvoice($customer, 9000);
        $this->postJson('/api/sales/payments', ['invoice_id' => $paid->id, 'amount' => 9000])->assertCreated();
        $note = $this->returnGoods($paid, 1)->json('data');
        $next = $this->confirmedInvoice($customer, 2000);
        $url  = "/api/sales/returns/{$note['id']}";
        $this->postJson("$url/allocate", ['date' => now()->toDateString(), 'allocations' => [['document_id' => $next->id, 'amount' => 2000]]])->assertOk();
        $refund = $this->postJson("$url/refund", ['date' => now()->toDateString(), 'amount' => 1000, 'method' => 'cash'])->json('data.id');

        $this->postJson("$url/cancel")->assertJsonValidationErrors('status');
        $this->postJson("/api/accounting/vouchers/$refund/cancel")->assertOk();
        $this->postJson("$url/cancel")->assertOk();

        $this->assertSame(['paid', 0], [$paid->fresh()->status, $paid->fresh()->credited_amount]);
        $this->assertSame(['unpaid', 0], [$next->fresh()->status, $next->fresh()->credited_amount]);
        $this->assertSame([2000, 0], [$customer->fresh()->balance, $this->balance('2020')]);
        $this->assertBooksAgree($customer);

        $this->postJson("$url/refund", ['date' => now()->toDateString(), 'amount' => 1, 'method' => 'cash'])->assertJsonValidationErrors('status');
        $kinds = array_column($this->getJson("/api/sales/customers/{$customer->id}/statement")->json('data.rows'), 'kind');
        $this->assertContains('credit_note_cancelled', $kinds);
        $this->get("/api/exports/customer-statement?format=csv&party_id={$customer->id}")->assertOk();
    }

    public function test_a_credit_note_in_another_currency_is_cancelled_at_its_own_rates(): void
    {
        $this->stockIn();
        $this->postJson('/api/accounting/currencies', ['code' => 'EUR', 'name' => 'Euro', 'exchange_rate' => 50])->assertCreated();
        $customer = $this->createCustomer();
        $invoice  = $this->foreignInvoice($customer, 50);
        $this->postJson('/api/accounting/vouchers', [
            'type' => 'receipt', 'amount' => 9000, 'currency' => 'EUR', 'exchange_rate' => 50, 'party_type' => 'customer', 'party_id' => $customer->id,
            'date' => now()->toDateString(), 'method' => 'cash', 'cash_account_id' => $this->account('1010'),
            'allocations' => [['document_id' => $invoice->id, 'amount' => 9000]],
        ])->assertCreated();
        $note = $this->returnGoods($invoice, 1)->json('data');
        $next = $this->foreignInvoice($customer, 52);
        $before = $customer->fresh()->balance;
        $this->postJson("/api/sales/returns/{$note['id']}/allocate", [
            'date' => now()->toDateString(), 'allocations' => [['document_id' => $next->id, 'amount' => 4000]],
        ])->assertOk();
        $this->assertNotSame($before, $customer->fresh()->balance, 'The two rates differ');

        $this->postJson("/api/sales/returns/{$note['id']}/cancel")->assertOk();
        $this->assertSame(9000 * 52, $customer->fresh()->balance);
        $this->assertSame(0, $next->fresh()->base_settled);
        $this->assertBooksAgree($customer);
    }

    public function test_a_credit_note_whose_goods_were_sold_again_stays(): void
    {
        $this->stock('in', ['qty' => 1, 'cost_per_unit' => 500]);
        $customer = $this->createCustomer();
        $note     = $this->returnGoods($this->confirmedInvoice($customer), 1)->json('data');
        $this->confirmedInvoice($customer);

        $this->postJson("/api/sales/returns/{$note['id']}/cancel")->assertJsonValidationErrors('status');
        $this->assertDatabaseHas('return_notes', ['id' => $note['id'], 'cancelled_on' => null]);
        $this->assertBooksAgree($customer);
    }

    // ── Purchase returns ──────────────────────────────────────────────────────

    public function test_cancelling_a_debit_note_puts_the_goods_back_and_owes_the_vendor_again(): void
    {
        $vendor = $this->createVendor();
        $bill   = $this->receiveGoods($vendor, now()->toDateString());
        $send   = fn (int $qty) => $this->postJson('/api/purchasing/returns', [
            'grn_id' => $bill->grn_id, 'date' => now()->toDateString(),
            'lines'  => [['grn_line_id' => GrnLine::where('grn_id', $bill->grn_id)->value('id'), 'qty' => $qty]],
        ]);
        $note = $send(4)->assertCreated()->json('data.id');

        $this->postJson("/api/sales/returns/$note/cancel")->assertNotFound();
        $this->postJson("/api/purchasing/returns/$note/cancel")->assertOk();
        $this->assertSame([50000, 10, 'unpaid'], [$vendor->fresh()->balance, $this->onHand(), $bill->fresh()->status]);
        $this->assertBooksAgree($vendor);

        $send(10)->assertCreated();
        $this->assertSame([0, 0], [$vendor->fresh()->balance, $this->onHand()]);
        $this->assertBooksAgree($vendor);
    }

    // ── Cashier returns ───────────────────────────────────────────────────────

    public function test_a_cashier_return_is_cancelled_while_its_session_is_open(): void
    {
        $this->stock('in', ['qty' => 5, 'cost_per_unit' => 500]);
        $session = $this->openSession(0);
        $sale    = $this->sell($session, 2, 1000, [['method' => 'cash', 'amount' => 2000]])->json('data');
        $back    = fn () => $this->postJson('/api/pos/returns', [
            'pos_transaction_id' => $sale['id'], 'method' => 'cash',
            'lines' => [['pos_transaction_line_id' => $sale['lines'][0]['id'], 'qty' => 1]],
        ])->assertCreated()->json('data.id');

        $return = $back();
        $this->assertSame([1000, 4], [$this->expectedCash(), $this->onHand()]);
        $this->postJson("/api/pos/returns/$return/cancel")->assertOk()->assertJsonPath('data.cancelled_on', now()->toDateString());
        $this->assertSame([2000, 3], [$this->expectedCash(), $this->onHand()]);
        $this->assertSame([0, 2000], [$this->balance('4030'), $this->balance('1010')]);
        $this->getJson("/api/pos/sessions/$session/report")->assertJsonPath('data.returns.count', 0);
        $this->postJson("/api/pos/returns/$return/cancel")->assertJsonValidationErrors('status');
        $this->assertStockMatchesLedger();

        $last = $back();
        $this->postJson("/api/pos/sessions/$session/close", ['actual_cash' => 1000])->assertOk();
        $this->postJson("/api/pos/returns/$last/cancel")->assertJsonValidationErrors('status');
        $this->assertJournalsBalanced();
    }

    // ── Payroll ───────────────────────────────────────────────────────────────

    public function test_an_approved_payroll_goes_back_to_a_draft_and_can_be_approved_again(): void
    {
        $employee = Employee::where('status', 'active')->firstOrFail();
        $employee->update(['base_salary' => 300000]);
        Employee::whereKeyNot($employee->id)->update(['status' => 'terminated']);
        $this->postJson('/api/accounting/vouchers', [
            'type' => 'payment', 'amount' => 20000, 'party_type' => 'employee', 'party_id' => $employee->id,
            'date' => '2026-01-05', 'method' => 'cash', 'cash_account_id' => $this->account('1010'),
        ])->assertCreated();
        $run = $this->postJson('/api/hr/payroll/run', ['month' => 1, 'year' => 2026])->json('data.id');

        $this->postJson("/api/hr/payroll/$run/cancel")->assertJsonValidationErrors('status');
        $this->postJson("/api/hr/payroll/$run/approve")->assertOk();
        $this->assertSame(0, $this->balance('1050'));

        $this->postJson("/api/hr/payroll/$run/cancel")->assertOk()->assertJsonPath('data.status', 'draft')->assertJsonPath('data.paid_from', null);
        $this->assertSame([20000, 0], [$this->balance('1050'), $this->balance('5020')]);

        $this->postJson("/api/hr/payroll/$run/items", ['employee_id' => $employee->id, 'category' => 'bonus', 'amount' => 5000])->assertCreated();
        $this->postJson("/api/hr/payroll/$run/approve", ['paid_from' => 'bank'])->assertOk();
        $this->postJson("/api/hr/payroll/$run/cancel")->assertOk();
        $this->postJson("/api/hr/payroll/$run/approve", ['paid_from' => 'bank'])->assertOk();

        $first = ['5020' => 300000, '1050' => -20000, '1010' => -280000];
        $again = ['5020' => 305000, '1050' => -20000, '1015' => -285000];
        $minus = fn (array $entry) => array_map(fn (int $amount) => -$amount, $entry);
        $this->assertSource('payroll_run', $run, [$first, $minus($first), $again, $minus($again), $again]);
        // January shows only what was paid for it in the end.
        $this->getJson('/api/reports/income-statement?from=2026-01-01&to=2026-01-31')->assertJsonPath('data.expenses', 305000);
    }

    public function test_a_payroll_matched_with_the_bank_stays_approved(): void
    {
        $run = $this->postJson('/api/hr/payroll/run', ['month' => 1, 'year' => 2026])->json('data.id');
        $this->postJson("/api/hr/payroll/$run/approve", ['paid_from' => 'bank'])->assertOk();
        $entry = DB::table('payroll_runs')->where('id', $run)->value('journal_entry_id');
        // Only the mark on the line matters here, not the statement it came from.
        DB::statement('SET FOREIGN_KEY_CHECKS=0');
        $match = DB::table('bank_matches')->insertGetId(['company_id' => $this->admin->company_id, 'bank_statement_id' => 1]);
        DB::statement('SET FOREIGN_KEY_CHECKS=1');
        DB::table('journal_lines')->where('journal_entry_id', $entry)->where('credit', '>', 0)->update(['bank_match_id' => $match]);

        $this->postJson("/api/hr/payroll/$run/cancel")->assertJsonValidationErrors('status');
        $this->assertDatabaseHas('payroll_runs', ['id' => $run, 'status' => 'approved']);
    }

    // ── Transfers, time and roles ─────────────────────────────────────────────

    public function test_a_transfer_keeps_the_cost_of_every_unit(): void
    {
        $this->stock('in', ['qty' => 2, 'cost_per_unit' => 500, 'date' => now()->subDays(3)->toDateString()]);
        $this->stock('in', ['qty' => 2, 'cost_per_unit' => 601]);
        $to = Warehouse::create(['company_id' => $this->admin->company_id, 'name' => 'Second']);

        $this->stock('transfer', ['from_warehouse_id' => Warehouse::firstOrFail()->id, 'to_warehouse_id' => $to->id, 'qty' => 3]);
        $this->assertSame([1, 3], [$this->onHand(), $this->onHand($to->id)]);
        $this->assertSame([[2, 500], [1, 601]], StockLayer::where('warehouse_id', $to->id)->orderBy('id')->get()
            ->map(fn ($layer) => [$layer->qty_remaining, $layer->cost_per_unit])->all());
        $this->assertStockMatchesLedger();
    }

    public function test_the_day_and_the_receipts_follow_egypt(): void
    {
        $this->assertSame('Africa/Cairo', config('app.timezone'));
        $this->travelTo('2026-06-30 22:30:00 UTC'); // already July in Cairo
        $this->stock('in', ['qty' => 1, 'cost_per_unit' => 500]);
        $sale = $this->sell($this->openSession(0), 1, 1000, [['method' => 'cash', 'amount' => 1000]])->assertCreated()->json('data');
        $this->assertSame('2026-07-01 01:30:00', $sale['date']);
        $this->assertStringStartsWith('TXN-20260701-', $sale['transaction_number']);
    }

    public function test_who_can_cancel_and_what_a_sales_rep_sees(): void
    {
        $this->admin->syncRoles(['Sales Rep']);
        $this->getJson('/api/inventory/products')->assertOk();
        $this->getJson('/api/inventory/warehouses')->assertOk();
        $this->postJson('/api/inventory/products', [])->assertForbidden();
        $this->postJson('/api/hr/payroll/1/cancel')->assertForbidden();
        $this->postJson('/api/pos/returns/1/cancel')->assertForbidden();
        $this->postJson('/api/purchasing/returns/1/cancel')->assertForbidden();
        $this->postJson('/api/sales/returns/1/cancel')->assertNotFound();
        $this->getJson('/api/reports/sales')->assertForbidden();
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private function confirmedInvoice(Customer $customer, int $total = 9000): Invoice
    {
        $invoice = $this->createInvoice($customer, $total);
        $this->confirmInvoice($invoice)->assertOk();

        return $invoice->fresh();
    }

    private function foreignInvoice(Customer $customer, float $rate): Invoice
    {
        $quotation = $this->postJson('/api/sales/quotations', [
            'customer_id' => $customer->id, 'date' => now()->toDateString(), 'currency' => 'EUR', 'exchange_rate' => $rate,
            'lines'       => [['product_id' => $this->product(), 'qty' => 1, 'unit_price' => 9000]],
        ])->assertCreated()->json('data.id');
        $order   = $this->postJson("/api/sales/quotations/$quotation/convert")->json('data.id');
        $invoice = Invoice::findOrFail($this->postJson("/api/sales/orders/$order/invoice")->json('data.id'));
        $this->postJson("/api/sales/invoices/{$invoice->id}/confirm", ['warehouse_id' => Warehouse::firstOrFail()->id, 'exchange_rate' => $rate])->assertOk();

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

    private function returnGoods(Invoice $invoice, int $qty)
    {
        return $this->postJson('/api/sales/returns', [
            'invoice_id' => $invoice->id, 'warehouse_id' => Warehouse::firstOrFail()->id, 'date' => now()->toDateString(),
            'lines'      => [['invoice_line_id' => $invoice->lines()->value('id'), 'qty' => $qty]],
        ]);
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
