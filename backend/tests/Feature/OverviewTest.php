<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Models\User;
use App\Modules\CRM\Models\Opportunity;
use App\Modules\HR\Models\Attendance;
use App\Modules\HR\Models\Employee;
use App\Modules\HR\Models\LeaveRequest;
use App\Modules\HR\Models\LeaveType;
use App\Modules\Inventory\Models\Product;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Reports\Services\OverviewService;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\ChecksAccounting;
use Tests\Concerns\CreatesDocuments;
use Tests\TestCase;

class OverviewTest extends TestCase
{
    use ChecksAccounting, CreatesDocuments, RefreshDatabase;

    protected string $seeder = DatabaseSeeder::class;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutMiddleware(ThrottleRequests::class);
        $this->travelTo('2026-05-10 10:00:00');
        $this->admin = $this->actAs('admin@erp.test');
    }

    private function overview(string $module): array
    {
        return $this->getJson("/api/overview/$module")->assertOk()->json('data');
    }

    /** The change in the figures and the tasks, whatever the seeder left there. */
    private function change(array $before, array $after): array
    {
        $change = [];
        foreach (['figures', 'tasks'] as $part) {
            foreach ($after[$part] as $name => $value) {
                if (is_int($value) && $value !== $before[$part][$name]) {
                    $change[$name] = $value - $before[$part][$name];
                }
            }
        }
        ksort($change);

        return $change;
    }

    public function test_sales_and_purchases_follow_their_documents_and_returns(): void
    {
        $sales      = $this->overview('sales');
        $purchasing = $this->overview('purchasing');
        $vendor     = $this->createVendor(['name' => 'Big Vendor']);
        $this->receiveGoods($vendor, '2026-05-10', '2026-05-15'); // 10 × 50.00
        $customer = $this->createCustomer(['name' => 'Ali']);
        $invoice  = $this->createInvoice($customer, 20000);
        $this->confirmInvoice($invoice, '2026-05-12')->assertOk();
        $this->createInvoice($customer, 7000); // a draft

        $this->assertSame(['invoices_draft' => 1, 'receivable' => 20000, 'sales' => 20000], $this->change($sales, $this->overview('sales')));
        $this->assertSame(['bills_due' => 1, 'payable' => 50000, 'purchases' => 50000], $this->change($purchasing, $this->overview('purchasing')));
        $this->assertContains(['id' => $customer->id, 'name' => 'Ali', 'value' => 20000], $this->overview('sales')['lists']['customers']);
        $this->assertContains(['id' => $vendor->id, 'name' => 'Big Vendor', 'value' => 50000], $this->overview('purchasing')['lists']['vendors']);

        // Next month, up to the same day: sold before, late now, and half of it came in.
        $this->travelTo('2026-06-10 10:00:00');
        $this->postJson('/api/sales/payments', ['invoice_id' => $invoice->id, 'amount' => 8000, 'method' => 'cash', 'date' => '2026-06-10'])->assertCreated();
        $now = $this->overview('sales');
        $this->assertSame([0, 20000, 8000, 0], array_map(fn (string $name) => $now['figures'][$name], ['sales', 'sales_before', 'collected', 'collected_before']));
        $this->assertSame([12000, 12000], array_map(fn (string $name) => $now['figures'][$name] - $sales['figures'][$name], ['receivable', 'overdue']));
        $this->assertSame(1, $now['tasks']['invoices_overdue'] - $sales['tasks']['invoices_overdue']);
        $this->assertCount(12, $now['trend']);
        $this->assertSame(['date' => '2026-06', 'sales' => 0], $now['trend'][11]);
        $this->assertSame(20000, $now['trend'][10]['sales']);

        // What came back is not a sale.
        $this->postJson('/api/sales/returns', [
            'invoice_id' => $invoice->id, 'warehouse_id' => Warehouse::firstOrFail()->id, 'date' => '2026-06-10',
            'lines'      => [['invoice_line_id' => $invoice->lines()->value('id'), 'qty' => 1]],
        ])->assertCreated();
        $this->assertSame(-20000, $this->overview('sales')['figures']['sales']);
    }

    public function test_the_inventory_agrees_with_the_books(): void
    {
        $product = Product::findOrFail($this->product());
        $before = $this->overview('inventory');
        $this->stock('in', ['qty' => 100, 'cost_per_unit' => 4000, 'date' => '2026-05-10']);
        $this->stock('out', ['qty' => 30, 'date' => '2026-05-10']);
        $bare = Product::create(['name' => 'Nothing left', 'sku' => 'NONE', 'reorder_point' => 5, 'cost_price' => 100, 'selling_price' => 200]);
        $now  = $this->overview('inventory');

        $this->assertSame($this->balance('1030'), $now['figures']['stock_value']);
        $this->assertSame([400000, 1], [$now['figures']['came_in'] - $before['figures']['came_in'], $now['figures']['products'] - $before['figures']['products']]);
        $this->assertSame($now['figures']['went_out'], $now['trend'][11]['went_out']);
        $this->assertGreaterThan(0, $now['figures']['went_out']);

        // Down to its reorder point, then nothing.
        $product->update(['reorder_point' => 1000000]);
        $low = $this->overview('inventory');
        $this->assertSame($now['tasks']['low_stock'] + 1, $low['tasks']['low_stock']);
        $this->assertLessThanOrEqual($low['lists']['low_stock'][0]['reorder_point'], $low['lists']['low_stock'][0]['value']);
        foreach (['low' => 'low_stock', 'out' => 'out_of_stock'] as $stock => $task) {
            $this->assertSame($low['tasks'][$task], $this->getJson("/api/inventory/products?stock=$stock")->json('meta.total'));
        }
        $this->assertContains($bare->id, array_column($this->getJson('/api/inventory/products?stock=out')->json('data'), 'id'));
        $bare->delete();
        $this->assertSame($now['tasks']['out_of_stock'] - 1, $this->overview('inventory')['tasks']['out_of_stock']);
    }

    public function test_the_accounting_page_agrees_with_the_ledger(): void
    {
        $before = $this->overview('accounting');
        $entry  = fn (int $amount) => $this->postJson('/api/accounting/journal-entries', [
            'date' => '2026-05-10', 'reference' => 'T', 'description' => 'Test',
            'lines' => [['account_id' => $this->account('1010'), 'debit' => $amount, 'credit' => 0], ['account_id' => $this->account('4010'), 'debit' => 0, 'credit' => $amount]],
        ])->assertCreated()->json('data.id');
        $posted = $entry(5000);
        $this->postJson("/api/accounting/journal-entries/$posted/post")->assertOk();
        $entry(900); // a draft moves nothing

        $now = $this->overview('accounting');
        $this->assertSame(['cash' => 5000, 'journal_draft' => 1, 'profit' => 5000, 'revenue' => 5000], $this->change($before, $now));
        $this->assertContains($this->balance('1010'), array_column($now['lists']['cash'], 'value'));
        $this->assertSame($now['figures']['revenue'], $now['trend'][11]['revenue']);
    }

    public function test_hr_counts_people_and_keeps_the_payroll_to_itself(): void
    {
        $employees = Employee::where('status', 'active')->limit(3)->get();
        $before    = $this->overview('hr');
        Attendance::create(['employee_id' => $employees[0]->id, 'date' => '2026-05-10', 'type' => 'present']);
        Attendance::create(['employee_id' => $employees[1]->id, 'date' => '2026-05-09', 'type' => 'absent']);
        $leave = fn (string $status, string $from, string $to) => LeaveRequest::create([
            'employee_id' => $employees[1]->id, 'leave_type_id' => LeaveType::firstOrFail()->id, 'from_date' => $from, 'to_date' => $to, 'status' => $status,
        ]);
        $leave('approved', '2026-05-08', '2026-05-11');
        $leave('pending', '2026-05-20', '2026-05-21');

        $now = $this->overview('hr');
        $this->assertSame(['leaves_pending' => 1, 'on_leave' => 1, 'present' => 1, 'unrecorded' => -2], $this->change($before, $now));
        $this->assertSame([14, '2026-05-10', 1], [count($now['trend']), $now['trend'][13]['date'], $now['trend'][13]['present']]);
        $this->assertSame(1, $now['trend'][12]['absent'] - $before['trend'][12]['absent']);
        $this->assertSame([4, '2026-05-11'], [$now['lists']['leaves'][0]['value'], $now['lists']['leaves'][0]['until']]);

        $run = $this->postJson('/api/hr/payroll/run', ['month' => 4, 'year' => 2026])->assertCreated()->json('data.id');
        $this->assertSame(1, $this->overview('hr')['tasks']['payroll_draft']);
        $this->postJson("/api/hr/payroll/$run/approve", ['paid_from' => 'bank'])->assertOk();
        $figures = $this->overview('hr')['figures'];
        $this->assertSame('2026-04', $figures['payroll_month']);
        $this->assertGreaterThan(0, $figures['payroll']);

        $this->signInWith('view-hr');
        $seen = $this->overview('hr');
        $this->assertArrayNotHasKey('payroll', $seen['figures']);
        $this->assertArrayNotHasKey('payroll_draft', $seen['tasks']);
    }

    public function test_crm_shows_what_is_open_won_and_late(): void
    {
        $before = $this->overview('crm');
        $lead   = $this->postJson('/api/crm/leads', ['name' => 'Mona', 'phone' => '0100', 'source' => 'phone'])->assertCreated()->json('data.id');
        $deal   = fn (int $amount, ?string $on = null) => $this->postJson('/api/crm/opportunities', [
            'title' => 'Deal', 'amount' => $amount, 'lead_id' => $lead, 'expected_on' => $on,
        ])->assertCreated()->json('data.id');
        $deal(3000, '2026-05-09');
        $this->postJson("/api/crm/opportunities/{$deal(1000)}/stage", ['stage' => 'lost', 'lost_reason' => 'Price'])->assertOk();
        Opportunity::findOrFail($deal(7000))->update(['stage' => 'won', 'closed_on' => '2026-05-10']);
        $this->postJson('/api/crm/follow-ups', ['lead_id' => $lead, 'type' => 'call', 'due_on' => '2026-05-10'])->assertCreated();

        $now = $this->overview('crm');
        $this->assertSame([3000, 7000, 1], [
            $now['figures']['open'] - $before['figures']['open'], $now['figures']['won'] - $before['figures']['won'], $now['figures']['leads'] - $before['figures']['leads'],
        ]);
        $this->assertSame([1, 1], [
            $now['tasks']['follow_ups_due'] - $before['tasks']['follow_ups_due'], $now['tasks']['opportunities_late'] - $before['tasks']['opportunities_late'],
        ]);
        $this->assertSame(1000, $now['trend'][11]['lost'] - $before['trend'][11]['lost']);
        $this->assertSame(['new', 'qualified', 'proposal', 'negotiation'], array_column($now['lists']['stages'], 'name'));
        $this->assertContains('Mona', array_column($now['lists']['follow_ups'], 'name'));
    }

    public function test_each_page_needs_its_permission_and_shows_one_company(): void
    {
        foreach (OverviewService::MODULES as $module => $permission) {
            $this->signInWith($permission);
            $this->getJson("/api/overview/$module")->assertOk()->assertJsonStructure(['data' => ['figures', 'tasks', 'trend', 'lists']]);
            foreach (OverviewService::MODULES as $other => $needed) {
                if ($needed !== $permission) {
                    $this->getJson("/api/overview/$other")->assertForbidden();
                }
            }
        }

        $this->actAs('admin@erp.test');
        $this->receiveGoods($this->createVendor(), '2026-05-10', '2026-05-15');
        $this->confirmInvoice($this->createInvoice($this->createCustomer()), '2026-05-12')->assertOk();

        $other = Company::create(['name' => 'Second']);
        $this->admin->update(['company_id' => $other->id]);
        Sanctum::actingAs($this->admin->fresh());
        foreach (['sales', 'purchasing', 'inventory', 'accounting', 'crm'] as $module) {
            $data = app(OverviewService::class)->of($module, $this->admin->fresh());
            $this->assertSame([0], array_values(array_unique([0, ...array_filter($data['figures'], fn ($v) => $v !== null), ...$data['tasks']])), $module);
        }
        $this->assertSame([0, 0, 0], array_values(app(OverviewService::class)->of('hr', $this->admin->fresh())['figures']));
    }

    /** A user with one permission only. */
    private function signInWith(string $permission): void
    {
        $user = User::create([
            'name' => 'One', 'email' => uniqid().'@erp.test', 'password' => 'password', 'is_active' => true, 'company_id' => $this->admin->company_id,
        ]);
        $user->givePermissionTo($permission);
        Sanctum::actingAs($user);
    }
}
