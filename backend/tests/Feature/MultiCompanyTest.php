<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Models\User;
use App\Modules\Accounting\Models\Account;
use App\Modules\Accounting\Models\JournalEntry;
use App\Modules\Auth\Repositories\Interfaces\UserRepositoryInterface;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Purchasing\Models\Vendor;
use App\Modules\Sales\Models\Customer;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Route;
use Spatie\Permission\Models\Role;
use Tests\Concerns\ChecksAccounting;
use Tests\Concerns\CreatesDocuments;
use Tests\TestCase;

class MultiCompanyTest extends TestCase
{
    use ChecksAccounting, CreatesDocuments, RefreshDatabase;

    protected string $seeder = DatabaseSeeder::class;

    private const COMPANY = ['name' => 'Second Co', 'currency' => 'EGP', 'tax_rate' => 14, 'fiscal_year_start_month' => 7];

    private int $first;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutMiddleware(ThrottleRequests::class);
        $this->first = $this->actAs('admin@erp.test')->company_id;
    }

    // ── Adding a company ──────────────────────────────────────────────────────

    public function test_a_new_company_starts_with_its_own_accounts_and_can_work_at_once(): void
    {
        $second = $this->addCompany();
        $this->assertSame(1, DB::table('activity_logs')->where('company_id', $second)->count(), 'Only the company itself is logged');

        $this->enter('admin@erp.test', $second);
        $this->getJson('/api/settings/company')->assertJsonPath('data.name', 'Second Co')->assertJsonPath('data.tax_rate', 14);
        $this->assertSame(33, Account::count());
        $this->assertSame([$second], Account::with('parent')->get()->pluck('parent.company_id')->filter()->unique()->values()->all());
        $this->getJson('/api/accounting/bank-accounts')->assertJsonCount(1, 'data');
        $this->getJson('/api/hr/employees')->assertJsonCount(0, 'data');

        // The same code as in the first company, and a voucher that posts to the new accounts.
        $voucher = $this->postJson('/api/accounting/vouchers', [
            'type' => 'receipt', 'date' => '2026-01-05', 'amount' => 5000, 'method' => 'cash',
            'cash_account_id' => $this->account('1010'), 'counter_account_id' => $this->account('3010'),
        ])->assertCreated()->json('data');
        $this->assertEntry($voucher['journal_entry_id'], ['1010' => 5000, '3010' => -5000]);
        $this->assertSame(5000, $this->balance('1010'));

        $this->enter('admin@erp.test', $this->first);
        $this->assertSame(0, $this->balance('1010'));
    }

    public function test_only_those_allowed_add_or_close_companies(): void
    {
        $this->actAs('accountant@erp.test');
        $this->getJson('/api/settings/companies')->assertForbidden();
        $this->postJson('/api/settings/companies', self::COMPANY)->assertForbidden();

        $second = $this->addCompany();
        $this->putJson("/api/settings/companies/{$this->first}/status", ['is_active' => false])->assertJsonValidationErrors('is_active');
        $this->putJson('/api/settings/companies/'.Company::create(['name' => 'Hidden'])->id.'/status', ['is_active' => false])->assertNotFound();
        $this->getJson('/api/settings/companies')->assertJsonCount(2, 'data')->assertJsonMissing(['name' => 'Hidden']);

        $token = $this->login();
        $this->withRealToken($token)->putJson('/api/auth/company', ['company_id' => $second])->assertOk();
        $this->actAs('admin@erp.test')->update(['company_id' => $this->first]);
        $this->actAs('admin@erp.test');
        $this->putJson("/api/settings/companies/$second/status", ['is_active' => false])->assertOk()->assertJsonPath('data.is_active', false);

        $this->withRealToken($token)->getJson('/api/auth/me')->assertUnauthorized();
        $token = $this->login();
        $this->withRealToken($token)->getJson('/api/auth/me')->assertJsonPath('data.companies', [['id' => $this->first, 'name' => 'Demo Company']]);
        $this->withRealToken($token)->putJson('/api/auth/company', ['company_id' => $second])->assertJsonValidationErrors('company_id');
    }

    // ── Signing in and changing company ───────────────────────────────────────

    public function test_each_login_works_in_its_own_company(): void
    {
        $second = $this->addCompany();
        [$office, $phone] = [$this->login(), $this->login()];

        $this->withRealToken($office)->getJson('/api/auth/me')
            ->assertJsonPath('data.company_id', $this->first)->assertJsonCount(2, 'data.companies');
        $this->withRealToken($office)->putJson('/api/auth/company', ['company_id' => $second])
            ->assertOk()->assertJsonPath('data.company_id', $second)->assertJsonPath('data.roles', ['Super Admin']);

        // The change stays for this login and does not move the other device.
        $this->withRealToken($office)->getJson('/api/settings/company')->assertJsonPath('data.id', $second);
        $this->withRealToken($office)->getJson('/api/sales/customers')->assertJsonCount(0, 'data');
        $this->withRealToken($phone)->getJson('/api/settings/company')->assertJsonPath('data.id', $this->first);
        $this->withRealToken($phone)->getJson('/api/sales/customers')->assertJsonCount(2, 'data');

        // The next login starts where the user was last.
        $this->withRealToken($this->login())->getJson('/api/auth/me')->assertJsonPath('data.company_id', $second);
    }

    public function test_a_company_the_user_is_not_in_cannot_be_opened(): void
    {
        $second = $this->addCompany();
        $token  = $this->login('accountant@erp.test');

        $this->withRealToken($token)->putJson('/api/auth/company', ['company_id' => $second])->assertJsonValidationErrors('company_id');
        $this->withRealToken($token)->getJson('/api/settings/company')->assertJsonPath('data.id', $this->first);

        User::factory()->create(['email' => 'nowhere@erp.test', 'password' => 'password', 'company_id' => null]);
        $this->postJson('/api/auth/login', ['email' => 'nowhere@erp.test', 'password' => 'password'])->assertForbidden();
    }

    // ── Users and roles ───────────────────────────────────────────────────────

    public function test_a_user_has_different_roles_in_each_company(): void
    {
        $second     = $this->addCompany();
        $accountant = User::where('email', 'accountant@erp.test')->firstOrFail();

        $this->enter('admin@erp.test', $second);
        $this->getJson('/api/auth/users')->assertJsonCount(1, 'data');
        $this->getJson('/api/auth/users/available')->assertJsonCount(2, 'data')->assertJsonMissing(['email' => 'admin@erp.test']);
        $this->postJson("/api/auth/users/{$accountant->id}/join", ['roles' => []])->assertJsonValidationErrors('roles');
        $this->postJson("/api/auth/users/{$accountant->id}/join", ['roles' => ['Sales Rep']])
            ->assertOk()->assertJsonPath('data.roles', ['Sales Rep'])->assertJsonPath('data.companies_count', 2);
        $this->postJson("/api/auth/users/{$accountant->id}/join", ['roles' => ['Sales Rep']])->assertNotFound();

        $token = $this->login('accountant@erp.test');
        $this->withRealToken($token)->getJson('/api/accounting/accounts')->assertOk();
        $this->withRealToken($token)->getJson('/api/sales/customers')->assertForbidden();
        $this->withRealToken($token)->putJson('/api/auth/company', ['company_id' => $second])->assertJsonPath('data.roles', ['Sales Rep']);
        $this->withRealToken($token)->getJson('/api/accounting/accounts')->assertForbidden();
        $this->withRealToken($token)->getJson('/api/sales/customers')->assertOk();

        // Taking them out of one company leaves the other as it was.
        $this->enter('admin@erp.test', $second);
        $this->deleteJson("/api/auth/users/{$accountant->id}")->assertNoContent();
        $this->withRealToken($token)->getJson('/api/auth/me')->assertUnauthorized();
        $this->withRealToken($this->login('accountant@erp.test'))->getJson('/api/auth/me')
            ->assertJsonPath('data.company_id', $this->first)->assertJsonPath('data.roles', ['Accountant'])->assertJsonCount(1, 'data.companies');
    }

    public function test_a_company_cannot_be_used_to_reach_into_another_one(): void
    {
        $other = $this->otherAdmin('boss@erp.test', 'Boss Co');
        $admin = User::where('email', 'admin@erp.test')->firstOrFail();
        app(UserRepositoryInterface::class)->joinCompany($admin, $other->company_id, ['Viewer']);

        // Boss manages the admin in Boss Co only: a new password would open the first company.
        $this->actAs('boss@erp.test');
        $this->getJson('/api/auth/users/available')->assertJsonCount(0, 'data');
        $same = ['name' => $admin->name, 'email' => $admin->email, 'is_active' => true];
        $url  = "/api/auth/users/{$admin->id}";
        foreach ([['password' => 'taken-over-1'], ['email' => 'mine@erp.test'], ['is_active' => false]] as $change) {
            $this->putJson($url, $change + $same + ['roles' => ['Viewer']])->assertJsonValidationErrors('user');
        }
        $this->putJson($url, $same + ['roles' => ['Accountant']])->assertOk()->assertJsonPath('data.roles', ['Accountant']);
        $this->assertSame('Demo', str($admin->fresh()->company->name)->before(' ')->value());

        // The roles are shared, so changing one that the first company uses would change what its users may do.
        $hr = Role::findByName('HR Manager', 'sanctum');
        $this->putJson("/api/auth/roles/{$hr->id}", ['name' => 'HR Manager', 'permissions' => ['view-hr', 'manage-users']])->assertJsonValidationErrors('role');
        $this->deleteJson("/api/auth/roles/{$hr->id}")->assertJsonValidationErrors('role');
        $this->getJson('/api/auth/roles')->assertJsonPath('data.1.name', 'HR Manager')->assertJsonPath('data.1.users_count', 0);
    }

    // ── The data ──────────────────────────────────────────────────────────────

    public function test_no_screen_shows_anything_of_another_company(): void
    {
        $this->fillFirstCompany();
        $second = $this->addCompany();
        $names  = ['SECRET', 'Demo Company', 'Acme', 'Laptop', 'Alice', 'Main Warehouse', 'TechSupply', 'Engineering', 'Annual Leave', 'accountant@erp.test'];

        // Without this, an endpoint that shows nothing to anyone would pass.
        $this->assertStringContainsString('SECRET', $this->getJson('/api/sales/invoices')->content());
        $of    = fn (string $table) => DB::table($table)->where('company_id', $this->first)->max('id');
        $asked = [
            'api/accounting/ledger'                  => ['account_id' => DB::table('accounts')->where(['company_id' => $this->first, 'code' => '5030'])->value('id')],
            'api/accounting/vouchers/open-documents' => ['party_type' => 'customer', 'party_id' => $of('customers')],
            'api/hr/attendance'                      => ['employee_id' => $of('employees')],
        ];
        $this->enter('admin@erp.test', $second);

        $lists = $records = 0;
        foreach (Route::getRoutes()->getRoutesByMethod()['GET'] as $route) {
            $uri = $route->uri();
            if (! str_starts_with($uri, 'api/') || in_array($uri, ['api/health', 'api/auth/me', 'api/auth/users/available', 'api/settings/companies'], true)) {
                continue;
            }
            if (! str_contains($uri, '{')) {
                // Lists of one record: ask for a record of the first company.
                $response = $this->getJson("/$uri".(isset($asked[$uri]) ? '?'.http_build_query($asked[$uri]) : ''));
                $this->assertContains($response->status(), isset($asked[$uri]) ? [200, 404, 422] : [200, 422], $uri);
                foreach ($names as $name) {
                    $this->assertStringNotContainsString($name, $response->content(), $uri);
                }
                $lists++;
            } elseif (isset(self::RECORDS[$uri])) {
                $key = self::RECORDS[$uri];
                $id  = is_string($key) ? DB::table($key)->where('company_id', $this->first)->min('id') : DB::table($key[0])->where('company_id', $this->first)->orderByDesc($key[1])->value($key[1]);
                $this->assertNotNull($id, $uri);
                $this->assertSame(404, $this->getJson('/'.preg_replace('/\{\w+\}/', $id, $uri))->status(), $uri);
                $records++;
            } else {
                $this->assertContains($uri, self::NOT_RECORDS, "$uri is new: add it to one of the two lists");
            }
        }
        $this->assertGreaterThan(40, $lists);
        $this->assertSame(count(self::RECORDS), $records);

        foreach (['customers', 'leads', 'opportunities', 'manufacturing-orders', 'employees', 'fixed-assets', 'invoices', 'receipts', 'payments', 'journal-entries', 'activity', 'income-statement', 'budget'] as $export) {
            $this->assertStringNotContainsString('SECRET', $this->get("/api/exports/$export?format=csv")->assertOk()->streamedContent());
        }
        foreach (['revenue', 'expenses'] as $total) {
            $this->getJson('/api/reports/income-statement?from=2000-01-01&to=2100-01-01')->assertJsonPath("data.$total", 0);
        }
    }

    /** GET route => the table its id comes from, or the table and the column. */
    private const RECORDS = [
        'api/accounting/accounts/{account}'               => 'accounts',
        'api/accounting/bank-accounts/{bank_account}'     => 'bank_accounts',
        'api/accounting/journal-entries/{journal_entry}'  => 'journal_entries',
        'api/accounting/vouchers/{voucher}'               => 'vouchers',
        'api/assets/fixed-assets/{fixed_asset}'           => 'fixed_assets',
        'api/budgets/{budget}'                            => 'budgets',
        'api/crm/leads/{lead}'                            => 'leads',
        'api/crm/opportunities/{opportunity}'             => 'opportunities',
        'api/hr/departments/{department}'                 => 'departments',
        'api/hr/employees/{employee}'                     => 'employees',
        'api/hr/leaves/types/{type}'                      => 'leave_types',
        'api/hr/payroll/{id}'                             => 'payroll_runs',
        'api/hr/positions/{position}'                     => 'positions',
        'api/inventory/products/{product}'                => 'products',
        'api/inventory/warehouses/{warehouse}'            => 'warehouses',
        'api/manufacturing/boms/{bom}'                    => 'boms',
        'api/manufacturing/orders/{order}'                => 'manufacturing_orders',
        'api/pos/receipts/{number}'                       => ['pos_transactions', 'transaction_number'],
        'api/pos/sessions/{id}/report'                    => 'pos_sessions',
        'api/pos/transactions/{id}'                       => 'pos_transactions',
        'api/purchasing/bills/{bill}'                     => 'vendor_bills',
        'api/purchasing/grn/{grn}'                        => 'goods_received_notes',
        'api/purchasing/purchase-orders/{purchase_order}' => 'purchase_orders',
        'api/purchasing/vendors/{id}/statement'           => 'vendors',
        'api/purchasing/vendors/{vendor}'                 => 'vendors',
        'api/sales/customers/{customer}'                  => 'customers',
        'api/sales/customers/{id}/statement'              => 'customers',
        'api/sales/invoices/{invoice}'                    => 'invoices',
        'api/sales/orders/{order}'                        => 'sales_orders',
        'api/sales/quotations/{quotation}'                => 'quotations',
        'api/sales/returns/{return}'                      => 'return_notes',
        'api/sales/returns/{id}/open-documents'           => 'return_notes',
        'api/auth/users/{user}'                           => ['company_user', 'user_id'],
    ];

    /** Checked by other tests, or without a record of one company. */
    private const NOT_RECORDS = [
        'api/documents/{id}', 'api/documents/{id}/download', 'api/exports/{name}', 'api/hr/payroll/{id}/payslip/{emp}',
        'api/accounting/bank-statements/{id}', 'api/purchasing/returns/{return}', 'api/purchasing/returns/{id}/open-documents',
    ];

    public function test_records_of_another_company_cannot_be_used_in_a_new_one(): void
    {
        $this->fillFirstCompany();
        $id = fn (string $table) => DB::table($table)->where('company_id', $this->first)->min('id');
        [$customer, $product, $warehouse, $employee, $account, $vendor] = array_map($id, ['customers', 'products', 'warehouses', 'employees', 'accounts', 'vendors']);
        [$department, $position, $leaveType, $order, $session] = array_map($id, ['departments', 'positions', 'leave_types', 'purchase_orders', 'pos_sessions']);
        $branch = DB::table('branches')->insertGetId(['company_id' => $this->first, 'name' => 'Branch']);
        [$lead, $opportunity] = array_map($id, ['leads', 'opportunities']);
        $stranger = User::where('email', 'hr@erp.test')->value('id');

        $second = $this->addCompany();
        $this->enter('admin@erp.test', $second);
        $mine = ['product_id' => $this->postJson('/api/inventory/products', ['name' => 'Mine', 'sku' => 'M', 'selling_price' => 100, 'cost_price' => 50, 'unit_of_measure' => 'pcs', 'reorder_point' => 0])->assertCreated()->json('data.id')];
        $store = $this->postJson('/api/inventory/warehouses', ['name' => 'Mine'])->assertCreated()->json('data.id');
        $line  = ['lines' => [['product_id' => $product, 'qty' => 1, 'unit_price' => 1, 'unit_cost' => 1, 'qty_received' => 1]]];
        $entry = fn (int $a) => ['account_id' => $a, 'debit' => 0, 'credit' => 0];

        foreach ([
            ['post', 'sales/quotations', ['customer_id' => $customer, 'date' => '2026-01-01'] + $line, ['customer_id', 'lines.0.product_id']],
            ['post', 'purchasing/purchase-orders', ['vendor_id' => $vendor, 'date' => '2026-01-01'] + $line, ['vendor_id', 'lines.0.product_id']],
            ['post', 'purchasing/grn', ['purchase_order_id' => $order, 'warehouse_id' => $warehouse, 'date' => '2026-01-01'] + $line, ['purchase_order_id', 'warehouse_id', 'lines.0.product_id']],
            ['post', 'inventory/stock/in', ['product_id' => $product, 'warehouse_id' => $store, 'qty' => 1, 'cost_per_unit' => 1], ['product_id']],
            ['post', 'inventory/stock/out', $mine + ['warehouse_id' => $warehouse, 'qty' => 1], ['warehouse_id']],
            ['post', 'inventory/stock/transfer', $mine + ['from_warehouse_id' => $store, 'to_warehouse_id' => $warehouse, 'qty' => 1], ['to_warehouse_id']],
            ['post', 'inventory/warehouses', ['name' => 'x', 'branch_id' => $branch], ['branch_id']],
            ['post', 'pos/sessions/open', ['opening_float' => 0, 'warehouse_id' => $warehouse], ['warehouse_id']],
            ['post', 'pos/transactions', ['pos_session_id' => $session, 'payments' => [['method' => 'cash', 'amount' => 1]]] + $line, ['pos_session_id', 'lines.0.product_id']],
            ['post', 'hr/employees', ['name' => 'x', 'base_salary' => 1, 'department_id' => $department, 'position_id' => $position, 'branch_id' => $branch], ['department_id', 'position_id', 'branch_id']],
            ['post', 'hr/departments', ['name' => 'x', 'manager_id' => $employee], ['manager_id']],
            ['post', 'hr/positions', ['name' => 'x', 'department_id' => $department], ['department_id']],
            ['post', 'hr/leaves', ['employee_id' => $employee, 'leave_type_id' => $leaveType, 'from_date' => '2026-01-01', 'to_date' => '2026-01-02'], ['employee_id', 'leave_type_id']],
            ['post', 'assets/fixed-assets', ['name' => 'x', 'category' => 'other', 'source' => 'vendor', 'vendor_id' => $vendor, 'branch_id' => $branch, 'purchase_date' => '2026-01-01', 'cost' => 1], ['vendor_id', 'branch_id']],
            ['post', 'assets/fixed-assets', ['name' => 'x', 'category' => 'other', 'source' => 'cash', 'cash_account_id' => $account, 'purchase_date' => '2026-01-01', 'cost' => 1], ['cash_account_id']],
            ['post', 'manufacturing/boms', ['product_id' => $product, 'qty' => 1] + $line, ['product_id', 'lines.0.product_id']],
            ['post', 'manufacturing/orders', ['product_id' => $product, 'warehouse_id' => $warehouse, 'qty' => 1, 'date' => '2026-01-01'], ['product_id', 'warehouse_id']],
            ['post', 'crm/leads', ['name' => 'x', 'assigned_to' => $stranger], ['assigned_to']],
            ['post', 'crm/opportunities', ['title' => 'x', 'amount' => 1, 'customer_id' => $customer], ['customer_id']],
            ['post', 'crm/opportunities', ['title' => 'x', 'amount' => 1, 'lead_id' => $lead], ['lead_id']],
            ['post', 'crm/follow-ups', ['type' => 'call', 'due_on' => '2026-01-01', 'lead_id' => $lead], ['lead_id']],
            ['post', 'crm/follow-ups', ['type' => 'call', 'due_on' => '2026-01-01', 'opportunity_id' => $opportunity], ['opportunity_id']],
            ['post', 'sales/quotations', ['customer_id' => $customer, 'opportunity_id' => $opportunity, 'date' => '2026-01-01'] + $line, ['opportunity_id']],
            ['post', 'budgets', ['year_start' => '2026-07-01', 'branch_id' => $branch, 'lines' => [['account_id' => $account, 'amounts' => array_fill(0, 12, 1)]]], ['branch_id', 'lines.0.account_id']],
            ['post', 'accounting/accounts', ['code' => '9', 'name' => 'x', 'type' => 'asset', 'parent_id' => $account], ['parent_id']],
            ['post', 'accounting/journal-entries', ['date' => '2026-01-01', 'branch_id' => $branch, 'lines' => [$entry($account), $entry($account)]], ['lines.0.account_id', 'branch_id']],
        ] as [$method, $url, $data, $errors]) {
            $this->{$method.'Json'}("/api/$url", $data)->assertJsonValidationErrors($errors);
        }

        // Any other form must use the same rule.
        foreach (File::allFiles(app_path('Modules')) as $file) {
            $this->assertDoesNotMatchRegularExpression("/['|]exists:/", $file->getContents(), $file->getFilename().' accepts records of other companies: use InCompany::exists()');
        }
    }

    public function test_two_companies_sell_at_the_same_time_with_their_own_numbers(): void
    {
        $this->stockIn();
        $number = $this->sell($this->openSession(0), 1, 9000, [['method' => 'cash', 'amount' => 9000]])->assertCreated()->json('data.transaction_number');

        $this->enter('admin@erp.test', $this->addCompany(['tax_rate' => 0]));
        $this->postJson('/api/inventory/products', ['name' => 'Mine', 'sku' => 'PROD-001', 'selling_price' => 100, 'cost_price' => 50, 'unit_of_measure' => 'pcs', 'reorder_point' => 0])->assertCreated();
        $this->postJson('/api/inventory/warehouses', ['name' => 'Main Warehouse'])->assertCreated();
        $this->stockIn();
        $sale = $this->sell($this->openSession(0), 1, 700, [['method' => 'cash', 'amount' => 700]])->assertCreated()->json('data');

        $this->assertSame($number, $sale['transaction_number']);
        $this->getJson("/api/pos/receipts/$number")->assertOk()->assertJsonPath('data.total', 700);
        $this->assertSame(700, $this->expectedCash());
        $this->assertJournalsBalanced();
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    /** One record of every kind, through the API. */
    private function fillFirstCompany(): void
    {
        $this->receiveGoods($this->createVendor(['name' => 'SECRET Vendor']), now()->toDateString());
        $invoice = $this->createInvoice($this->createCustomer(['name' => 'SECRET Customer']));
        $this->confirmInvoice($invoice)->assertOk();
        $this->postJson("/api/sales/invoices/{$invoice->id}/pay", ['date' => now()->toDateString(), 'amount' => 1000, 'method' => 'cash']);
        $this->postJson('/api/accounting/vouchers', [
            'type' => 'payment', 'date' => now()->toDateString(), 'amount' => 500, 'method' => 'cash', 'notes' => 'SECRET rent',
            'cash_account_id' => $this->account('1010'), 'counter_account_id' => $this->account('5030'),
        ])->assertCreated();
        $this->sell($this->openSession(0), 1, 9000, [['method' => 'cash', 'amount' => 9000]])->assertCreated();
        $this->postJson('/api/hr/payroll/run', ['month' => 1, 'year' => 2026])->assertSuccessful();
        $this->postJson('/api/sales/returns', [
            'invoice_id' => $invoice->id, 'date' => now()->toDateString(), 'warehouse_id' => Warehouse::firstOrFail()->id,
            'lines' => [['invoice_line_id' => $invoice->lines()->value('id'), 'qty' => 1]],
        ])->assertCreated();
        $this->postJson('/api/assets/fixed-assets', [
            'name' => 'SECRET car', 'category' => 'vehicle', 'source' => 'cash', 'cash_account_id' => $this->account('1010'),
            'purchase_date' => now()->toDateString(), 'cost' => 6000, 'life_months' => 6,
        ])->assertCreated();
        $this->postJson('/api/assets/depreciation', ['through' => now()->format('Y-m')])->assertCreated();
        $made = $this->postJson('/api/inventory/products', ['name' => 'SECRET set', 'sku' => 'SET', 'selling_price' => 100, 'cost_price' => 50, 'unit_of_measure' => 'pcs', 'reorder_point' => 0])->assertCreated()->json('data.id');
        $this->postJson('/api/manufacturing/boms', ['product_id' => $made, 'qty' => 1, 'lines' => [['product_id' => $this->product(), 'qty' => 1]]])->assertCreated();
        $this->postJson('/api/manufacturing/orders', ['product_id' => $made, 'warehouse_id' => Warehouse::firstOrFail()->id, 'qty' => 1, 'date' => now()->toDateString()])->assertCreated();
        $lead = $this->postJson('/api/crm/leads', ['name' => 'SECRET Lead'])->assertCreated()->json('data.id');
        $this->postJson('/api/crm/opportunities', ['lead_id' => $lead, 'title' => 'SECRET deal', 'amount' => 100])->assertCreated();
        $this->postJson('/api/crm/follow-ups', ['lead_id' => $lead, 'type' => 'call', 'due_on' => '2026-01-01', 'notes' => 'SECRET call'])->assertCreated();
        $secret = $this->postJson('/api/accounting/accounts', ['code' => '5999', 'name' => 'SECRET costs', 'type' => 'expense'])->assertCreated()->json('data.id');
        $this->postJson('/api/budgets', ['year_start' => now()->startOfYear()->toDateString(), 'lines' => [['account_id' => $secret, 'amounts' => array_fill(0, 12, 100)]]])->assertCreated();
        $this->assertGreaterThan(0, JournalEntry::count());
        $this->assertNotNull(Customer::where('name', 'SECRET Customer')->first() && Vendor::where('name', 'SECRET Vendor')->first());
    }

    private function addCompany(array $data = []): int
    {
        $this->actAs('admin@erp.test');

        return $this->postJson('/api/settings/companies', $data + self::COMPANY)->assertCreated()->json('data.id');
    }

    /** Someone who may do anything, but only in a company of their own. */
    private function otherAdmin(string $email, string $company): User
    {
        $user = User::factory()->create(['email' => $email, 'company_id' => null]);
        $id   = Company::create(['name' => $company, 'currency' => 'EGP'])->id;
        app(UserRepositoryInterface::class)->joinCompany($user, $id, ['Super Admin']);
        $user->update(['company_id' => $id]);

        return $user;
    }

    private function enter(string $email, int $companyId): User
    {
        User::where('email', $email)->update(['company_id' => $companyId]);

        return $this->actAs($email);
    }

    private function login(string $email = 'admin@erp.test'): string
    {
        return $this->postJson('/api/auth/login', ['email' => $email, 'password' => 'password'])->assertOk()->json('data.token');
    }

    private function withRealToken(string $token): static
    {
        $this->app['auth']->forgetGuards();

        return $this->withToken($token);
    }
}
