<?php

namespace Tests\Feature;

use App\Modules\Inventory\Models\Product;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Sales\Models\Invoice;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Tests\Concerns\ChecksAccounting;
use Tests\Concerns\CreatesDocuments;
use Tests\TestCase;

class SalesReportTest extends TestCase
{
    use ChecksAccounting, CreatesDocuments, RefreshDatabase;

    protected string $seeder = DatabaseSeeder::class;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutMiddleware(ThrottleRequests::class);
        $this->actAs('admin@erp.test');
        $this->travelTo('2026-05-20 10:00:00');
        $this->stock('in', ['qty' => 100, 'cost_per_unit' => 4000, 'date' => '2026-05-01']);
    }

    public function test_sales_by_customer_product_and_period_agree_with_the_books(): void
    {
        $ali  = $this->createCustomer(['name' => 'Ali']);
        $mona = $this->createCustomer(['name' => 'Mona']);
        $this->invoice($ali, 9000);
        $returned = $this->invoice($mona, 20000);
        $gone     = $this->invoice($mona, 7000);
        $this->createInvoice($mona, 5555); // a draft
        $this->postJson("/api/sales/invoices/{$gone->id}/cancel")->assertOk();
        $sale = $this->sell($this->openSession(0), 3, 5000, [['method' => 'cash', 'amount' => 15000]])->json('data');

        $this->travelTo('2026-06-02 23:30:00');
        $this->postJson('/api/pos/returns', [
            'pos_transaction_id' => $sale['id'], 'method' => 'cash', 'lines' => [['pos_transaction_line_id' => $sale['lines'][0]['id'], 'qty' => 1]],
        ])->assertCreated();
        $credit = $this->postJson('/api/sales/returns', [
            'invoice_id' => $returned->id, 'warehouse_id' => Warehouse::firstOrFail()->id, 'date' => '2026-06-02',
            'lines'      => [['invoice_line_id' => $returned->lines()->value('id'), 'qty' => 1]],
        ])->assertCreated()->json('data.id');

        $total = ['documents' => 3, 'qty' => 3, 'sales' => 44000, 'returns' => 25000, 'net' => 19000, 'cost' => 12000, 'profit' => 7000, 'margin' => 36.8];
        $this->assertReport('customer', $total, [['Ali', 9000, 5000], [null, 10000, 2000], ['Mona', 0, 0]]);
        $this->assertReport('product', $total, [[Product::firstOrFail()->name, 19000, 7000]]);
        $this->assertReport('month', $total, [['2026-05', 44000, 24000], ['2026-06', -25000, -17000]]);
        $this->assertReport('day', $total, [['2026-05-20', 44000, 24000], ['2026-06-02', -25000, -17000]]);

        $books = $this->getJson('/api/reports/income-statement?from=2026-05-01&to=2026-06-30')->json('data');
        $this->assertSame([19000, 12000], [$books['revenue'], $books['expenses']]);

        // One month only, and a cancelled return is not a return any more.
        $this->assertSame(0, $this->report('customer', '2026-06-01', '2026-06-01')['total']['net']);
        $this->postJson("/api/sales/returns/$credit/cancel")->assertOk();
        $this->assertSame([5000, 39000], [$this->report('month')['total']['returns'], $this->report('month')['total']['net']]);

        $csv = $this->get('/api/exports/sales-report?format=csv&group=customer&from=2026-05-01&to=2026-06-30')->assertOk()->streamedContent();
        $this->assertStringContainsString('Cash customers (POS)', $csv);
        $this->assertStringContainsString('Mona', $csv);
    }

    public function test_amounts_are_in_the_company_currency_and_bad_filters_are_refused(): void
    {
        $this->postJson('/api/accounting/currencies', ['code' => 'EUR', 'name' => 'Euro', 'exchange_rate' => 50])->assertCreated();
        $quotation = $this->postJson('/api/sales/quotations', [
            'customer_id' => $this->createCustomer()->id, 'date' => '2026-05-20', 'currency' => 'EUR', 'exchange_rate' => 50,
            'lines'       => [['product_id' => $this->product(), 'qty' => 2, 'unit_price' => 1000]],
        ])->json('data.id');
        $order = $this->postJson("/api/sales/quotations/$quotation/convert")->json('data.id');
        $this->confirmInvoice(Invoice::findOrFail($this->postJson("/api/sales/orders/$order/invoice")->json('data.id')))->assertOk();

        $this->assertSame([100000, 8000], [$this->report('product')['total']['sales'], $this->report('product')['total']['cost']]);

        $this->getJson('/api/reports/sales?group=warehouse')->assertJsonValidationErrors('group');
        $this->getJson('/api/reports/sales?from=2026-06-02&to=2026-06-01')->assertJsonValidationErrors('to');
        $this->getJson('/api/reports/sales')->assertOk()->assertJsonPath('data.group', 'customer')->assertJsonPath('data.from_date', '2026-05-01');
    }

    private function invoice($customer, int $total): Invoice
    {
        $invoice = $this->createInvoice($customer, $total);
        $this->confirmInvoice($invoice)->assertOk();

        return $invoice;
    }

    private function report(string $group, string $from = '2026-05-01', string $to = '2026-06-30'): array
    {
        return $this->getJson("/api/reports/sales?group=$group&from=$from&to=$to")->assertOk()->json('data');
    }

    /** @param array<int, array{?string, int, int}> $rows name, net sales and profit */
    private function assertReport(string $group, array $total, array $rows): void
    {
        $report = $this->report($group);
        $this->assertEquals($total, array_intersect_key($report['total'], $total));
        $this->assertEqualsCanonicalizing($rows, array_map(fn (array $row) => [$row['name'], $row['net'], $row['profit']], $report['rows']));
    }
}
