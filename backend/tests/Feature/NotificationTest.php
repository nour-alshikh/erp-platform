<?php

namespace Tests\Feature;

use App\Modules\HR\Models\Employee;
use App\Modules\HR\Models\LeaveRequest;
use App\Modules\HR\Models\LeaveType;
use App\Modules\Inventory\Models\Product;
use App\Modules\Purchasing\Models\VendorBill;
use App\Modules\Sales\Models\Invoice;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\ChecksAccounting;
use Tests\Concerns\CreatesDocuments;
use Tests\TestCase;

class NotificationTest extends TestCase
{
    use ChecksAccounting, CreatesDocuments, RefreshDatabase;

    protected $seeder = DatabaseSeeder::class;

    protected function setUp(): void
    {
        parent::setUp();
        $this->actAs('admin@erp.test');
    }

    private function alerts(?string $type = null): \Illuminate\Support\Collection
    {
        return collect($this->getJson('/api/notifications')->assertOk()->json('data'))
            ->when($type, fn ($all) => $all->where('type', $type))->values();
    }

    private function invoice(string $dueDate, string $status = 'unpaid'): Invoice
    {
        return Invoice::create([
            'customer_id' => $this->createCustomer(['name' => 'Late Customer'])->id, 'invoice_number' => 'N-'.uniqid(), 'date' => '2026-01-01',
            'due_date' => $dueDate, 'status' => $status, 'subtotal' => 1000, 'tax' => 0, 'total' => 1000, 'paid_amount' => 400,
        ]);
    }

    public function test_overdue_invoices(): void
    {
        $late = $this->invoice(now()->subDays(4)->toDateString(), 'partial');
        $this->invoice(now()->toDateString());
        $this->invoice(now()->subDays(4)->toDateString(), 'paid');

        $alerts = $this->alerts('invoice_overdue');
        $this->assertSame(["invoice_overdue:{$late->id}"], $alerts->pluck('key')->all());
        $this->assertEquals(['number' => $late->invoice_number, 'party' => 'Late Customer', 'amount' => 600, 'currency' => null, 'due_date' => $late->due_date->toDateString(), 'days' => -4], $alerts[0]['data']);

        $late->update(['status' => 'paid']);
        $this->assertCount(0, $this->alerts('invoice_overdue'));
    }

    public function test_bills_due_within_a_week(): void
    {
        $vendor = $this->createVendor();
        foreach ([-2, 0, 7, 8] as $days) {
            VendorBill::create(['vendor_id' => $vendor->id, 'bill_number' => "D$days", 'date' => '2026-01-01',
                'due_date' => now()->addDays($days)->toDateString(), 'status' => 'unpaid', 'total' => 500, 'paid_amount' => 0]);
        }

        $this->assertEqualsCanonicalizing(['D-2', 'D0', 'D7'], $this->alerts('bill_due')->pluck('data.number')->all());
    }

    public function test_low_stock_in_each_warehouse(): void
    {
        Product::firstOrFail()->update(['reorder_point' => 5]);
        $this->stock('in', ['qty' => 8, 'cost_per_unit' => 100]);
        $this->assertCount(0, $this->alerts('low_stock'));

        $this->stock('out', ['qty' => 3]);
        $alert = $this->alerts('low_stock')->sole();
        $this->assertSame([5, 5], [$alert['data']['qty'], $alert['data']['reorder_point']]);
        $this->postJson('/api/notifications/read', ['keys' => [$alert['key']]])->assertNoContent();
        $this->assertTrue($this->alerts('low_stock')->sole()['read']);

        // Stock was filled and ran low again: a new alert, not the one already read.
        $this->stock('in', ['qty' => 5, 'cost_per_unit' => 100]);
        $this->assertCount(0, $this->alerts('low_stock'));
        $this->stock('out', ['qty' => 6]);
        $this->assertFalse($this->alerts('low_stock')->sole()['read']);

        Product::firstOrFail()->delete();
        $this->assertCount(0, $this->alerts('low_stock'));
    }

    public function test_leaves_waiting_for_approval(): void
    {
        $leave = LeaveRequest::create([
            'employee_id' => Employee::firstOrFail()->id, 'leave_type_id' => LeaveType::firstOrCreate(['name' => 'Annual'], ['days_allowed_per_year' => 21])->id,
            'from_date' => '2026-05-01', 'to_date' => '2026-05-03', 'status' => 'pending',
        ]);
        $this->assertSame('2026-05-01', $this->alerts('leave_pending')->sole()['data']['from']);

        $this->putJson("/api/hr/leaves/{$leave->id}/approve")->assertOk();
        $this->assertCount(0, $this->alerts('leave_pending'));
    }

    public function test_each_user_has_their_own_alerts_and_read_marks(): void
    {
        $late = $this->invoice(now()->subDay()->toDateString());
        $key  = "invoice_overdue:{$late->id}";
        $this->postJson('/api/notifications/read', ['keys' => [$key]])->assertNoContent();
        $this->postJson('/api/notifications/read', ['keys' => [$key]])->assertNoContent();
        $this->assertTrue($this->alerts('invoice_overdue')->sole()['read']);

        $this->actAs('accountant@erp.test'); // sees reports, not sales
        $this->assertFalse($this->alerts('invoice_overdue')->sole()['read']);

        $this->actAs('hr@erp.test');
        $this->assertCount(0, $this->alerts('invoice_overdue'));

        $this->postJson('/api/notifications/read', ['keys' => 'x'])->assertStatus(422);
    }
}
