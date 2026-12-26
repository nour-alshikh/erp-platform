<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Modules\Sales\Models\Customer;
use App\Modules\Sales\Models\Invoice;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\ChecksAccounting;
use Tests\Concerns\CreatesDocuments;
use Tests\TestCase;

/** Search, filters and pages, which every list shares through BaseRepository. */
class ListTest extends TestCase
{
    use ChecksAccounting, CreatesDocuments, RefreshDatabase;

    protected $seeder = DatabaseSeeder::class;

    protected function setUp(): void
    {
        parent::setUp();
        $this->actAs('admin@erp.test');
    }

    private function invoice(Customer $customer, string $number, array $data = []): Invoice
    {
        return Invoice::create($data + [
            'customer_id' => $customer->id, 'invoice_number' => $number, 'date' => '2026-03-01', 'due_date' => '2026-03-31',
            'status' => 'unpaid', 'subtotal' => 1000, 'tax' => 0, 'total' => 1000, 'paid_amount' => 0,
        ]);
    }

    public function test_lists_come_in_pages(): void
    {
        for ($i = 1; $i <= 20; $i++) {
            $this->createCustomer(['name' => sprintf('Page Customer %02d', $i)]);
        }

        $first = $this->getJson('/api/sales/customers?search=Page Customer')->assertOk();
        $first->assertJsonCount(15, 'data')->assertJsonPath('meta.total', 20)->assertJsonPath('meta.last_page', 2)
            ->assertJsonPath('data.0.name', 'Page Customer 01');
        $this->getJson('/api/sales/customers?search=Page Customer&page=2')->assertJsonCount(5, 'data')->assertJsonPath('data.4.name', 'Page Customer 20');
        $this->getJson('/api/sales/customers?search=Page Customer&per_page=5&page=2')->assertJsonPath('data.0.name', 'Page Customer 06');

        // Dropdowns need every record, not the first page.
        $this->getJson('/api/sales/customers?all=1&search=Page Customer')->assertJsonCount(20, 'data')->assertJsonPath('meta.last_page', 1);
        // A page size chosen in the address bar cannot load the whole table.
        $this->getJson('/api/sales/customers?per_page=100000')->assertJsonPath('meta.per_page', 100);
        $this->getJson('/api/sales/customers?page=-3&per_page=0')->assertOk();
    }

    public function test_documents_are_searched_and_filtered(): void
    {
        [$ali, $mona] = [$this->createCustomer(['name' => 'Ali Trading']), $this->createCustomer(['name' => '100%_Mona'])];
        $this->invoice($ali, 'T-001');
        $this->invoice($ali, 'T-002', ['status' => 'paid', 'date' => '2026-04-10']);
        $this->invoice($mona, 'T-003', ['status' => 'partial', 'due_date' => now()->addDays(3)->toDateString()]);

        $numbers = fn (string $query) => collect($this->getJson("/api/sales/invoices?$query")->assertOk()->json('data'))->pluck('invoice_number')->sort()->values()->all();

        $this->assertSame(['T-001', 'T-002'], $numbers('search=ali'));
        $this->assertSame(['T-002'], $numbers('search=t-002'));
        $this->assertSame(['T-001', 'T-003'], $numbers('status=unpaid,partial'));
        $this->assertSame(['T-002'], $numbers('date_from=2026-04-01&date_to=2026-04-30'));
        $this->assertSame(['T-001'], $numbers('overdue=1'));
        $this->assertSame(['T-003'], $numbers("customer_id={$mona->id}&status="));
        // % and _ are letters here, not wildcards.
        $this->assertSame(['T-003'], $numbers('search='.urlencode('%_')));
        $this->assertSame([], $numbers('search='.urlencode("' OR 1=1 --")));
        $this->getJson('/api/sales/invoices?status[]=paid&search[]=x')->assertOk();
    }

    public function test_numbers_made_from_the_id_can_be_searched(): void
    {
        $vendor = $this->createVendor(['name' => 'Nile Supplies']);
        $this->receiveGoods($vendor, now()->toDateString());
        $id = $this->getJson('/api/purchasing/purchase-orders?search=Nile')->assertJsonCount(1, 'data')->json('data.0.id');

        foreach (["PO-$id", "po$id", "#$id", (string) $id] as $text) {
            $this->getJson('/api/purchasing/purchase-orders?search='.urlencode($text))->assertJsonPath('data.0.id', $id);
        }
        $this->getJson("/api/purchasing/purchase-orders?search=SO-$id")->assertJsonCount(0, 'data');
    }

    public function test_every_list_pages_and_searches(): void
    {
        $this->receiveGoods($this->createVendor(), now()->toDateString());
        $this->confirmInvoice($this->createInvoice($this->createCustomer()))->assertOk();

        foreach ([
            'sales/customers', 'sales/quotations', 'sales/orders', 'sales/invoices', 'sales/returns',
            'purchasing/vendors', 'purchasing/purchase-orders', 'purchasing/grn', 'purchasing/bills', 'purchasing/returns',
            'inventory/products', 'inventory/stock', 'accounting/journal-entries', 'accounting/vouchers',
            'hr/employees', 'hr/leaves', 'hr/payroll', 'pos/sessions', 'settings/activity',
        ] as $list) {
            $this->getJson("/api/$list?search=1&date_from=2026-01-01&date_to=2027-12-31&per_page=2")
                ->assertOk()->assertJsonStructure(['data', 'meta' => ['current_page', 'last_page', 'total']]);
            $this->getJson("/api/$list?search=no-such-record-xyz")->assertOk()->assertJsonCount(0, 'data');
        }
    }

    public function test_lists_are_sorted_by_their_columns(): void
    {
        [$ali, $mona] = [$this->createCustomer(['name' => 'Ali Trading']), $this->createCustomer(['name' => 'Mona Stores'])];
        $this->invoice($mona, 'S-1', ['total' => 3000, 'paid_amount' => 2500, 'date' => '2026-03-03'])->forceFill(['base_settled' => 2500])->save();
        $this->invoice($ali, 'S-2', ['total' => 2000, 'date' => '2026-03-02']);
        $this->invoice($ali, 'S-3', ['total' => 10, 'currency' => 'USD', 'exchange_rate' => 500, 'date' => '2026-03-01']);

        $numbers = fn (string $sort) => collect($this->getJson("/api/sales/invoices?search=S-&sort=$sort")->assertOk()->json('data'))->pluck('invoice_number')->all();

        $this->assertSame(['S-3', 'S-2', 'S-1'], $numbers('date'));
        $this->assertSame(['S-3', 'S-1', 'S-2'], $numbers('-total'), 'another currency counts at its rate');
        $this->assertSame(['S-1', 'S-2', 'S-3'], $numbers('balance_due'));
        // Equal rows keep the usual order: the newest first.
        $this->assertSame(['S-2', 'S-3', 'S-1'], $numbers('customer.name'));
        $this->assertSame(['S-1', 'S-2', 'S-3'], $numbers('-customer.name'));
        foreach (['company_id', '0', '-', 'customer.nothing', urlencode('date;drop table invoices')] as $unknown) {
            $this->assertSame(['S-1', 'S-2', 'S-3'], $numbers($unknown));
        }
    }

    public function test_every_sort_of_every_list_works(): void
    {
        $this->withoutMiddleware(\Illuminate\Routing\Middleware\ThrottleRequests::class);
        $lists = [
            'Sales\\Customer' => 'sales/customers', 'Sales\\Quotation' => 'sales/quotations', 'Sales\\SalesOrder' => 'sales/orders',
            'Sales\\Invoice' => 'sales/invoices', 'Accounting\\ReturnNote' => 'sales/returns', 'Purchasing\\Vendor' => 'purchasing/vendors',
            'Purchasing\\PurchaseOrder' => 'purchasing/purchase-orders', 'Purchasing\\Grn' => 'purchasing/grn', 'Purchasing\\VendorBill' => 'purchasing/bills',
            'Inventory\\Product' => 'inventory/products', 'Inventory\\StockMovement' => 'inventory/stock', 'Accounting\\JournalEntry' => 'accounting/journal-entries',
            'Accounting\\Voucher' => 'accounting/vouchers', 'HR\\Employee' => 'hr/employees', 'HR\\LeaveRequest' => 'hr/leaves', 'HR\\PayrollRun' => 'hr/payroll',
            'POS\\PosSession' => 'pos/sessions', 'Settings\\ActivityLog' => 'settings/activity', 'Assets\\FixedAsset' => 'assets/fixed-assets',
            'Assets\\DepreciationRun' => 'assets/depreciation', 'CRM\\Lead' => 'crm/leads', 'CRM\\Opportunity' => 'crm/opportunities',
            'Manufacturing\\Bom' => 'manufacturing/boms', 'Manufacturing\\ManufacturingOrder' => 'manufacturing/orders',
        ];

        foreach ($lists as $repository => $url) {
            [$module, $name] = explode('\\', $repository);
            $sorts = (new \ReflectionClassConstant("App\\Modules\\{$module}\\Repositories\\{$name}Repository", 'SORTS'))->getValue();

            foreach ($sorts as $key => $value) {
                $sort = is_int($key) ? $value : $key;
                $this->assertSame(200, $this->getJson("/api/$url?sort=-$sort")->status(), "$url by $sort");
            }
        }
    }

    public function test_lists_never_show_another_company(): void
    {
        $other    = Company::create(['name' => 'Other', 'currency' => 'USD']);
        $customer = Customer::create(['company_id' => $other->id, 'name' => 'Hidden Customer']);
        $this->invoice($customer, 'HIDDEN-1', ['company_id' => $other->id]);

        $this->getJson('/api/sales/customers?search=Hidden')->assertJsonCount(0, 'data');
        $this->getJson("/api/sales/invoices?all=1&search=HIDDEN&company_id={$other->id}")->assertJsonCount(0, 'data');
    }
}
