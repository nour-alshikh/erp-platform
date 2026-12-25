<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Modules\Reports\Services\ExportService;
use App\Modules\Sales\Models\Customer;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PhpOffice\PhpSpreadsheet\Cell\Cell;
use PhpOffice\PhpSpreadsheet\Cell\DefaultValueBinder;
use PhpOffice\PhpSpreadsheet\IOFactory;
use PhpOffice\PhpSpreadsheet\Worksheet\Worksheet;
use Tests\Concerns\ChecksAccounting;
use Tests\Concerns\CreatesDocuments;
use Tests\TestCase;

class ExportTest extends TestCase
{
    use ChecksAccounting, CreatesDocuments, RefreshDatabase;

    protected $seeder = DatabaseSeeder::class;

    protected function setUp(): void
    {
        parent::setUp();
        $this->actAs('admin@erp.test');
    }

    private function sheet(string $url, array $headers = []): Worksheet
    {
        $response = $this->get("/api/exports/$url", ['Accept' => 'application/json'] + $headers)->assertOk();

        // The export leaves its own binder set, and it would turn every number read here into text.
        Cell::setValueBinder(new DefaultValueBinder());

        return IOFactory::load($response->baseResponse->getFile()->getPathname())->getActiveSheet();
    }

    private function csv(string $url): string
    {
        return file_get_contents($this->get("/api/exports/$url", ['Accept' => 'application/json'])->assertOk()->baseResponse->getFile()->getPathname());
    }

    public function test_an_exported_list_has_the_filtered_rows_as_numbers(): void
    {
        $this->createCustomer(['name' => 'Export One', 'credit_limit' => 123456, 'phone' => '0100200']);
        $this->createCustomer(['name' => 'Export Two']);
        $this->createCustomer(['name' => 'Someone Else']);

        $sheet = $this->sheet('customers?search=Export');
        $rows  = $sheet->toArray(null, true, false);
        $this->assertSame(['Name', 'Phone', 'Email', 'Payment terms (days)', 'Credit limit', 'Balance'], $rows[0]);
        $this->assertSame(['Export One', 'Export Two'], array_column(array_slice($rows, 1), 0));
        $this->assertSame('0100200', $rows[1][1]); // still text, so the zero stays
        $this->assertSame(['n', 1234.56], [$sheet->getCell('E2')->getDataType(), (float) $rows[1][4]]);
        $this->assertEquals('0', $rows[1][5]); // zero is written, not left empty
    }

    public function test_csv_opens_in_arabic_and_cannot_run_formulas(): void
    {
        $this->createCustomer(['name' => 'شركة النيل', 'phone' => '+20 100 200', 'credit_limit' => 150000]);
        $this->createCustomer(['name' => '=HYPERLINK("http://x.test")']);

        $csv = $this->csv('customers?format=csv');
        $this->assertStringStartsWith("\xEF\xBB\xBF", $csv);
        $this->assertStringContainsString('"شركة النيل","+20 100 200"', $csv);
        $this->assertStringContainsString('"1500.00"', $csv);
        $this->assertStringContainsString('"\'=HYPERLINK', $csv);

        $cell = $this->sheet('customers?search='.urlencode('=HYPER'))->getCell('A2');
        $this->assertSame('s', $cell->getDataType());
    }

    public function test_every_export_works(): void
    {
        $vendor   = $this->createVendor();
        $customer = $this->createCustomer();
        $this->receiveGoods($vendor, now()->toDateString());
        $this->confirmInvoice($this->createInvoice($customer))->assertOk();
        $this->openSession(1000);

        foreach ([
            'customers', 'leads', 'opportunities', 'manufacturing-orders', 'quotations', 'sales-orders', 'invoices', 'sales-returns', 'vendors', 'purchase-orders', 'grn', 'bills', 'purchase-returns',
            'products', 'stock-movements', 'stock-levels', 'accounts', 'journal-entries', 'receipts', 'payments', 'employees', 'leaves',
            'pos-sessions', 'activity', 'trial-balance', 'income-statement', 'balance-sheet', 'vat-return', 'ar-aging', 'ap-aging',
            "ledger?account_id={$this->account('1020')}", "customer-statement?party_id={$customer->id}", "vendor-statement?party_id={$vendor->id}",
        ] as $name) {
            $sheet = $this->sheet($name);
            $this->assertNotNull($sheet->getCell('A1')->getValue(), $name);
            if (! in_array($name, ['sales-returns', 'purchase-returns', 'receipts', 'payments', 'leaves', 'leads', 'opportunities', 'manufacturing-orders'], true)) {
                $this->assertGreaterThan(1, $sheet->getHighestDataRow(), $name);
            }
        }

        $this->getJson('/api/exports/users')->assertNotFound();
        $this->getJson('/api/exports/invoices?format=pdf')->assertStatus(422);
        $this->getJson('/api/exports/trial-balance?from=2026-02-01&to=2026-01-01')->assertStatus(422);
        $this->getJson('/api/exports/ledger?account_id=999999')->assertNotFound();
    }

    public function test_an_exported_report_agrees_with_the_screen(): void
    {
        $this->receiveGoods($this->createVendor(), now()->toDateString());
        $this->confirmInvoice($this->createInvoice($this->createCustomer(), 9000))->assertOk();

        $report = $this->getJson('/api/reports/trial-balance')->json('data');
        $rows   = $this->sheet('trial-balance')->toArray(null, true, false);
        $total  = end($rows);
        $this->assertSame('Total', $total[1]);
        $this->assertEquals([$report['total_debit'] / 100, $report['total_credit'] / 100, 0], [$total[3], $total[4], $total[5]]);
        $this->assertCount(count($report['rows']) + 2, $rows);
    }

    public function test_arabic_headings_and_direction(): void
    {
        $sheet = $this->sheet('invoices', ['Accept-Language' => 'ar']);
        $this->assertSame(['الرقم', 'العميل', 'التاريخ'], array_slice($sheet->toArray()[0], 0, 3));
        $this->assertTrue($sheet->getRightToLeft());
    }

    public function test_an_export_needs_the_permission_of_its_screen_and_its_company(): void
    {
        $other = Company::create(['name' => 'Other', 'currency' => 'USD']);
        Customer::create(['company_id' => $other->id, 'name' => 'Hidden Customer']);
        $this->assertStringNotContainsString('Hidden', $this->csv("customers?format=csv&company_id={$other->id}"));

        $this->actAs('hr@erp.test');
        $this->getJson('/api/exports/employees')->assertOk();
        foreach (['customers', 'invoices', 'trial-balance', 'activity', 'stock-levels'] as $name) {
            $this->getJson("/api/exports/$name")->assertForbidden();
        }
    }

    public function test_too_many_rows_are_refused_instead_of_cut(): void
    {
        $now  = now()->toDateTimeString();
        $rows = array_map(fn (int $i) => ['company_id' => 1, 'name' => "Bulk $i", 'created_at' => $now, 'updated_at' => $now], range(1, ExportService::MAX_ROWS));
        foreach (array_chunk($rows, 1000) as $chunk) {
            Customer::insert($chunk);
        }

        $this->getJson('/api/exports/customers')->assertStatus(422)->assertJsonValidationErrors('export');
        $this->assertSame(ExportService::MAX_ROWS + 1, $this->sheet('customers?search=Bulk')->getHighestDataRow());
    }
}
