<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Modules\HR\Models\Employee;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Settings\Models\ActivityLog;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\ChecksAccounting;
use Tests\Concerns\CreatesDocuments;
use Tests\TestCase;

class ActivityLogTest extends TestCase
{
    use ChecksAccounting, CreatesDocuments, RefreshDatabase;

    protected $seeder = DatabaseSeeder::class;

    protected function setUp(): void
    {
        parent::setUp();
        $this->actAs('admin@erp.test');
    }

    private function log(string $type, int $id): array
    {
        return array_reverse($this->getJson("/api/settings/activity?subject_type=$type&subject_id=$id")->assertOk()->json('data'));
    }

    private function change(array $log, string $field): ?array
    {
        $change = collect($log['changes'])->firstWhere('field', $field);

        return $change ? [$change['old'], $change['new']] : null;
    }

    public function test_an_invoice_is_followed_from_creation_to_cancellation(): void
    {
        $user = $this->actAs('admin@erp.test');
        $this->stockIn();
        $invoice = $this->createInvoice($this->createCustomer(['name' => 'Log Customer']), 9000);
        $this->confirmInvoice($invoice)->assertOk();
        $this->postJson("/api/sales/invoices/{$invoice->id}/cancel")->assertOk();

        [$created, $confirmed, $cancelled] = $this->log('invoice', $invoice->id);
        $this->assertSame(['created', 'confirmed', 'cancelled'], [$created['event'], $confirmed['event'], $cancelled['event']]);
        $this->assertSame($user->name, $created['user']['name']);
        $this->assertSame($invoice->invoice_number, $created['label']);
        $this->assertSame([null, 'Log Customer'], $this->change($created, 'customer'));
        $this->assertSame([null, now()->toDateString()], $this->change($created, 'date'));
        $this->assertSame(['draft', 'unpaid'], $this->change($confirmed, 'status'));
        // An empty warehouse is the same field as the chosen one.
        $this->assertSame([null, Warehouse::firstOrFail()->name], $this->change($confirmed, 'warehouse'));
        $this->assertNotContains('warehouse_id', array_column($confirmed['changes'], 'field'));
        $this->assertSame(['unpaid', 'cancelled'], $this->change($cancelled, 'status'));
        $this->assertTrue(collect($created['changes'])->firstWhere('field', 'total')['money']);
    }

    public function test_edits_keep_the_old_and_new_values(): void
    {
        $customer = $this->createCustomer(['credit_limit' => 5000]);
        $this->putJson("/api/sales/customers/{$customer->id}", ['name' => 'New Name', 'credit_limit' => 7000])->assertOk();

        $edit = $this->log('customer', $customer->id)[1];
        $this->assertSame('updated', $edit['event']);
        $this->assertSame(['Test Customer', 'New Name'], $this->change($edit, 'name'));
        $this->assertSame([5000, 7000], $this->change($edit, 'credit_limit'));
        $this->assertNull($this->change($edit, 'phone'));

        // Saving the same values again is not a change.
        $this->putJson("/api/sales/customers/{$customer->id}", ['name' => 'New Name', 'credit_limit' => 7000])->assertOk();
        $this->assertCount(2, $this->log('customer', $customer->id));

        $this->deleteJson("/api/sales/customers/{$customer->id}")->assertSuccessful();
        $this->assertSame('deleted', $this->log('customer', $customer->id)[2]['event']);
    }

    public function test_lines_of_a_draft_are_logged(): void
    {
        $line = fn (int $qty) => ['product_id' => $this->product(), 'qty' => $qty, 'unit_price' => 1000];
        $data = ['customer_id' => $this->createCustomer()->id, 'date' => now()->toDateString()];
        $id   = $this->postJson('/api/sales/quotations', $data + ['lines' => [$line(1)]])->assertCreated()->json('data.id');
        $this->putJson("/api/sales/quotations/$id", $data + ['lines' => [$line(3)]])->assertOk();

        $logs  = $this->log('quotation', $id);
        $lines = $this->change(end($logs), 'lines');
        $this->assertStringContainsString('× 1: 10.00', $lines[0][0]);
        $this->assertStringContainsString('× 3: 30.00', $lines[1][0]);

        $entry = ['date' => now()->toDateString(), 'lines' => [
            ['account_id' => $this->account('1010'), 'debit' => 500, 'credit' => 0], ['account_id' => $this->account('3010'), 'debit' => 0, 'credit' => 500],
        ]];
        $entryId = $this->postJson('/api/accounting/journal-entries', $entry)->assertCreated()->json('data.id');
        $entry['lines'][0]['debit'] = $entry['lines'][1]['credit'] = 800;
        $this->putJson("/api/accounting/journal-entries/$entryId", $entry)->assertOk();
        $this->postJson("/api/accounting/journal-entries/$entryId/post")->assertOk();

        $logs = $this->log('journal_entry', $entryId);
        $this->assertSame(['created', 'updated', 'confirmed'], array_column($logs, 'event'));
        $this->assertStringContainsString('8.00', $this->change($logs[1], 'lines')[1][0]);
    }

    public function test_money_documents_are_logged_once_and_automatic_records_are_not(): void
    {
        $bill = $this->receiveGoods($this->createVendor(), now()->toDateString());
        $this->postJson('/api/purchasing/bill-payments', ['vendor_bill_id' => $bill->id, 'amount' => 1000, 'date' => now()->toDateString()])->assertCreated();
        $this->stock('in', ['qty' => 2, 'cost_per_unit' => 100]);

        $types = ActivityLog::pluck('subject_type')->countBy()->all();
        $this->assertSame(1, $types['voucher']);
        $this->assertSame(['created', 'updated'], array_column($this->log('vendor_bill', $bill->id), 'event'));
        // Only the manual movement: the goods received have their own log.
        $this->assertSame(1, $types['stock_movement']);
        $this->assertArrayNotHasKey('stock_layer', $types);
    }

    public function test_payroll_logs_what_the_user_typed(): void
    {
        $employee = Employee::where('status', 'active')->where('base_salary', '>', 0)->firstOrFail();
        $run      = $this->postJson('/api/hr/payroll/run', ['month' => 1, 'year' => 2026])->assertCreated()->json('data.id');
        $this->assertSame(0, ActivityLog::where('subject_type', 'payroll_item')->count());

        $items = $this->postJson("/api/hr/payroll/$run/items", ['employee_id' => $employee->id, 'category' => 'bonus', 'amount' => 5000])->assertCreated()->json('data.items');
        $bonus = collect($items)->firstWhere('category', 'bonus')['id'];
        $this->deleteJson("/api/hr/payroll/$run/items/$bonus")->assertOk();
        $this->postJson("/api/hr/payroll/$run/approve")->assertOk();

        $this->assertSame(['created', 'deleted'], array_column($this->log('payroll_item', $bonus), 'event'));
        $this->assertSame(['created', 'confirmed'], array_column($this->log('payroll_run', $run), 'event'));
    }

    public function test_a_refused_change_leaves_no_log(): void
    {
        $invoice = $this->createInvoice($this->createCustomer(), 9000); // no stock
        $this->confirmInvoice($invoice)->assertStatus(422);
        $this->assertCount(1, $this->log('invoice', $invoice->id));
    }

    public function test_only_the_permission_opens_it_and_only_for_the_same_company(): void
    {
        $other = Company::create(['name' => 'Other', 'currency' => 'USD']);
        ActivityLog::create(['company_id' => $other->id, 'event' => 'created', 'subject_type' => 'invoice', 'subject_id' => 1, 'label' => 'SECRET']);
        $this->getJson('/api/settings/activity?search=SECRET')->assertOk()->assertJsonCount(0, 'data');

        $this->actAs('accountant@erp.test');
        $this->getJson('/api/settings/activity')->assertForbidden();
    }
}
