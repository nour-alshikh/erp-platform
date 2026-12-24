<?php

namespace Tests\Feature;

use App\Modules\Accounting\Models\JournalEntry;
use App\Modules\HR\Models\Employee;
use App\Modules\Inventory\Models\Product;
use App\Modules\Inventory\Models\StockLayer;
use App\Modules\Inventory\Models\StockMovement;
use App\Modules\Inventory\Models\Warehouse;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Tests\Concerns\ChecksAccounting;
use Tests\Concerns\CreatesDocuments;
use Tests\TestCase;

/** Every operation that moves money or stock posts the right entry, and the books balance after all of them. */
class AccountingFlowTest extends TestCase
{
    use ChecksAccounting, CreatesDocuments, RefreshDatabase;

    protected string $seeder = DatabaseSeeder::class;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutMiddleware(ThrottleRequests::class);
        $this->actAs('admin@erp.test');
    }

    public function test_goods_received_and_invoice_entries(): void
    {
        $bill = $this->receiveGoods($this->createVendor(), now()->toDateString());
        $this->assertSource('grn', $bill->grn_id, [['1030' => 50000, '2010' => -50000]]);

        $invoice = $this->createInvoice($this->createCustomer(), 9000);
        $this->assertSame(1, JournalEntry::count(), 'A draft invoice posts nothing');
        $this->confirmInvoice($invoice)->assertOk();
        $this->assertSource('invoice', $invoice->id, [['1020' => 9000, '4010' => -9000], ['5010' => 5000, '1030' => -5000]]);
    }

    public function test_stock_is_sold_from_the_oldest_layer_first(): void
    {
        // Entered newest first, so the order must come from the date.
        $this->stock('in', ['qty' => 5, 'cost_per_unit' => 900, 'date' => now()->subDay()->toDateString()]);
        $this->stock('in', ['qty' => 4, 'cost_per_unit' => 500, 'date' => now()->subDays(9)->toDateString()]);

        $session = $this->openSession(0);
        $sale    = $this->sell($session, 6, 1000, [['method' => 'cash', 'amount' => 6000]])->assertCreated()->json('data');

        $this->assertSource('pos_transaction', $sale['id'], [
            ['1010' => 6000, '4020' => -6000],
            ['5010' => 3800, '1030' => -3800], // 4 × 500 + 2 × 900
        ]);
        $this->assertSame(3, $this->onHand());
        $this->assertSame(2700, $this->balance('1030'));
    }

    public function test_nothing_can_be_sold_without_enough_stock(): void
    {
        $this->stock('in', ['qty' => 1, 'cost_per_unit' => 500]);
        $session = $this->openSession(0);
        $before  = [JournalEntry::count(), StockMovement::count()];

        $this->sell($session, 2, 1000, [['method' => 'cash', 'amount' => 2000]])->assertJsonValidationErrors('lines');
        $this->stock('out', ['qty' => 2], 422);

        $empty   = Warehouse::orderByDesc('id')->firstOrFail();
        $invoice = $this->createInvoice($this->createCustomer());
        $this->postJson("/api/sales/invoices/{$invoice->id}/confirm", ['warehouse_id' => $empty->id])->assertJsonValidationErrors('warehouse_id');

        $this->assertSame('draft', $invoice->fresh()->status);
        $this->assertSame($before, [JournalEntry::count(), StockMovement::count()]);
        $this->assertSame(1, $this->onHand());
    }

    public function test_cashier_drawer_counts_the_float_and_cash_kept_after_change(): void
    {
        $this->stock('in', ['qty' => 10, 'cost_per_unit' => 500]);
        $session = $this->openSession(20000);

        $this->sell($session, 1, 7500, [['method' => 'cash', 'amount' => 10000]])->assertCreated();            // 2500 change
        $this->sell($session, 1, 5000, [['method' => 'card', 'amount' => 3000], ['method' => 'cash', 'amount' => 2000]])->assertCreated();
        $void = $this->sell($session, 2, 4000, [['method' => 'cash', 'amount' => 8000]])->assertCreated()->json('data');
        $this->assertSame(37500, $this->expectedCash());

        $this->postJson("/api/pos/transactions/{$void['id']}/void")->assertOk();
        $this->assertSame(29500, $this->expectedCash());
        $this->assertSame(8, $this->onHand());
        $this->assertSource('pos_transaction', $void['id'], [
            ['1010' => 8000, '4020' => -8000], ['5010' => 1000, '1030' => -1000],
            ['1010' => -8000, '4020' => 8000], ['5010' => -1000, '1030' => 1000],
        ]);
        $this->postJson("/api/pos/transactions/{$void['id']}/void")->assertUnprocessable();

        $this->postJson("/api/pos/sessions/$session/close", ['actual_cash' => 29000])
            ->assertOk()->assertJsonPath('data.variance', -500);
        $this->sell($session, 1, 1000, [['method' => 'cash', 'amount' => 1000]])->assertJsonValidationErrors('pos_session_id');
    }

    public function test_payroll_and_stock_adjustments(): void
    {
        $period = ['month' => now()->month, 'year' => now()->year];
        $run    = $this->postJson('/api/hr/payroll/run', $period)->assertSuccessful()->json('data.id');
        $this->assertSame(0, JournalEntry::count());
        $this->postJson("/api/hr/payroll/$run/approve")->assertOk();

        $salaries = (int) Employee::sum('base_salary');
        $this->assertSource('payroll_run', $run, [['5020' => $salaries, '1010' => -$salaries]]);
        $this->postJson("/api/hr/payroll/$run/approve")->assertUnprocessable();
        $this->postJson('/api/hr/payroll/run', $period)->assertJsonValidationErrors('month');

        $in = $this->stock('in', ['qty' => 10, 'cost_per_unit' => 300]);
        $this->assertEntry(JournalEntry::where('reference', "STOCK-IN-{$in['id']}")->firstOrFail()->id, ['1030' => 3000, '3010' => -3000]);
        $out = $this->stock('out', ['qty' => 2]);
        $this->assertEntry(JournalEntry::where('reference', "STOCK-OUT-{$out['id']}")->firstOrFail()->id, ['5010' => 600, '1030' => -600]);

        // A transfer moves goods but not value.
        $entries = JournalEntry::count();
        [$from, $to] = Warehouse::orderBy('id')->pluck('id')->all();
        $this->postJson('/api/inventory/stock/transfer', [
            'product_id' => $this->product(), 'from_warehouse_id' => $from, 'to_warehouse_id' => $to, 'qty' => 5,
        ])->assertCreated();
        $this->assertSame([3, 5], [$this->onHand($from), $this->onHand($to)]);
        $this->assertSame($entries, JournalEntry::count());
    }

    public function test_the_books_balance_after_a_whole_cycle(): void
    {
        $customer = $this->createCustomer();
        $vendor   = $this->createVendor();
        $this->postJson('/api/accounting/opening-balances', [
            'date'     => now()->subDays(5)->toDateString(),
            'accounts' => [['account_id' => $this->account('1010'), 'debit' => 5000000, 'credit' => 0]],
            'invoices' => [['party_id' => $customer->id, 'date' => now()->subDays(20)->toDateString(), 'amount' => 40000]],
            'bills'    => [['party_id' => $vendor->id, 'date' => now()->subDays(20)->toDateString(), 'amount' => 15000]],
            'stock'    => [['product_id' => $this->product(), 'warehouse_id' => Warehouse::firstOrFail()->id, 'qty' => 3, 'unit_cost' => 4000]],
        ])->assertCreated();

        $bill = $this->receiveGoods($vendor, now()->toDateString());
        $this->postJson('/api/purchasing/bill-payments', [
            'vendor_bill_id' => $bill->id, 'amount' => 20000, 'date' => now()->toDateString(), 'method' => 'cash',
        ])->assertCreated();

        $invoice = $this->createInvoice($customer, 9000);
        $this->confirmInvoice($invoice)->assertOk();
        $receipt = $this->postJson('/api/sales/payments', ['invoice_id' => $invoice->id, 'amount' => 9000])->assertCreated()->json('data.id');
        $this->postJson("/api/accounting/vouchers/$receipt/cancel")->assertOk();

        $session = $this->openSession(0);
        $this->sell($session, 4, 8000, [['method' => 'cash', 'amount' => 32000]])->assertCreated();
        $void = $this->sell($session, 1, 8000, [['method' => 'cash', 'amount' => 8000]])->assertCreated()->json('data.id');
        $this->postJson("/api/pos/transactions/$void/void")->assertOk();
        $this->stock('out', ['qty' => 1]);

        $run = $this->postJson('/api/hr/payroll/run', ['month' => now()->month, 'year' => now()->year])->json('data.id');
        $this->postJson("/api/hr/payroll/$run/approve")->assertOk();

        $this->assertJournalsBalanced();
        $end   = now()->endOfMonth()->toDateString(); // payroll is dated at the end of the month
        $trial = $this->getJson("/api/reports/trial-balance?from=2000-01-01&to=$end")->assertOk()->json('data');
        $this->assertGreaterThan(0, $trial['total_debit']);
        $this->assertSame($trial['total_debit'], $trial['total_credit']);

        $sheet  = $this->getJson("/api/reports/balance-sheet?as_of=$end")->assertOk()->json('data');
        $income = $this->getJson("/api/reports/income-statement?from=2000-01-01&to=$end")->assertOk()->json('data');
        $this->assertSame($sheet['assets'], $sheet['liabilities'] + $sheet['equity']);
        $this->assertSame($income['net_profit'], collect($sheet['rows'])->firstWhere('name', 'Current Year Earnings')['balance']);

        // Control accounts agree with the records behind them.
        $this->assertSame($customer->fresh()->balance, $this->balance('1020'));
        $this->assertSame($vendor->fresh()->balance, -$this->balance('2010'));
        $this->assertSame((int) StockLayer::selectRaw('SUM(qty_remaining * cost_per_unit) as value')->value('value'), $this->balance('1030'));
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    /** @param array<int, array<string, int>> $expected one item per entry, in the order they were posted */
    private function assertSource(string $type, int $id, array $expected): void
    {
        $entries = JournalEntry::where('source_type', $type)->where('source_id', $id)->orderBy('id')->pluck('id');
        $this->assertCount(count($expected), $entries);

        foreach ($entries as $i => $entryId) {
            $this->assertEntry($entryId, $expected[$i]);
        }
    }

    private function product(): int
    {
        return Product::firstOrFail()->id;
    }

    private function onHand(?int $warehouseId = null): int
    {
        return Product::firstOrFail()->currentStock($warehouseId ?? Warehouse::firstOrFail()->id);
    }

    private function stock(string $direction, array $data, int $status = 201): ?array
    {
        return $this->postJson("/api/inventory/stock/$direction", $data + [
            'product_id' => $this->product(), 'warehouse_id' => Warehouse::firstOrFail()->id,
        ])->assertStatus($status)->json('data');
    }

    private function openSession(int $float): int
    {
        return $this->postJson('/api/pos/sessions/open', ['opening_float' => $float, 'warehouse_id' => Warehouse::firstOrFail()->id])
            ->assertCreated()->json('data.id');
    }

    private function sell(int $session, int $qty, int $price, array $payments)
    {
        return $this->postJson('/api/pos/transactions', [
            'pos_session_id' => $session,
            'lines'          => [['product_id' => $this->product(), 'qty' => $qty, 'unit_price' => $price]],
            'payments'       => $payments,
        ]);
    }

    private function expectedCash(): int
    {
        return $this->getJson('/api/pos/sessions/current')->json('data.expected_cash');
    }
}
