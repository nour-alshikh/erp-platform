<?php

namespace Tests\Feature;

use App\Modules\Accounting\Models\JournalEntry;
use App\Modules\HR\Models\Employee;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Tests\Concerns\ChecksAccounting;
use Tests\TestCase;

class PayrollTest extends TestCase
{
    use ChecksAccounting, RefreshDatabase;

    protected string $seeder = DatabaseSeeder::class;

    private Employee $employee;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutMiddleware(ThrottleRequests::class);
        $this->actAs('admin@erp.test');

        $this->employee = Employee::firstOrFail();
        $this->employee->update(['base_salary' => 300000]);
        Employee::whereKeyNot($this->employee->id)->update(['status' => 'terminated']);
    }

    public function test_additions_deductions_rates_and_absence_make_one_balanced_entry(): void
    {
        $this->settings(['social_insurance_rate' => 11, 'payroll_tax_rate' => 10, 'deduct_absences' => true]);
        $this->absent('2026-03-02');
        $this->absent('2026-03-03');
        $this->absent('2026-04-01'); // another month
        $run = $this->runPayroll(3);

        $this->addItem($run, 'bonus', 50000)->assertCreated();
        $this->addItem($run, 'overtime', 10000)->assertCreated();
        $this->addItem($run, 'penalty', 5000)->assertCreated();

        // 300000 + 60000 − 20000 absence − 5000 = 335000; insurance 33000; tax 10% of 302000
        $this->assertSame([
            'absence' => 20000, 'base' => 300000, 'bonus' => 50000, 'insurance' => 33000,
            'overtime' => 10000, 'penalty' => 5000, 'tax' => 30200,
        ], $this->items($run));
        $this->assertSame(0, JournalEntry::count(), 'A draft posts nothing');

        $this->postJson("/api/hr/payroll/$run/approve", ['paid_from' => 'bank'])->assertOk()->assertJsonPath('data.paid_from', 'bank');
        $this->assertSource('payroll_run', $run, [[
            '5020' => 335000, '2030' => -33000, '2040' => -30200, '1015' => -271800,
        ]]);
        $this->assertSame('2026-03-31', JournalEntry::firstOrFail()->date->toDateString());

        $this->getJson("/api/hr/payroll/$run/payslip/{$this->employee->id}")->assertOk()
            ->assertJsonPath('data.earnings', 360000)
            ->assertJsonPath('data.deductions', 88200)
            ->assertJsonPath('data.net', 271800)
            ->assertJsonPath('data.employee.name', $this->employee->name)
            ->assertJsonCount(7, 'data.items');
        $this->getJson("/api/hr/payroll/$run/payslip/999999")->assertNotFound();
    }

    public function test_an_advance_is_repaid_over_the_next_salaries(): void
    {
        $this->payAdvance(400000);

        $first = $this->runPayroll(1);
        $this->assertSame(['advance' => 300000, 'base' => 300000], $this->items($first), 'Never more than the salary');

        $this->addItem($first, 'advance', 300001)->assertJsonValidationErrors('amount');
        $this->addItem($first, 'advance', 250000)->assertCreated();
        $this->assertSame(['advance' => 250000, 'base' => 300000], $this->items($first), 'A typed amount replaces the calculated one');
        $this->postJson("/api/hr/payroll/$first/approve")->assertOk();
        $this->assertSource('payroll_run', $first, [['5020' => 300000, '1050' => -250000, '1010' => -50000]]);
        $this->assertSame(150000, $this->balance('1050'));

        $second = $this->runPayroll(2);
        $this->assertSame(['advance' => 150000, 'base' => 300000], $this->items($second));
        $this->postJson("/api/hr/payroll/$second/approve")->assertOk();
        $this->assertSame(0, $this->balance('1050'));

        $this->assertSame(['base' => 300000], $this->items($this->runPayroll(3)));
    }

    public function test_a_salary_can_skip_the_advance(): void
    {
        $this->payAdvance(10000);
        $run = $this->runPayroll(1);
        $this->addItem($run, 'advance', 0)->assertCreated();
        $this->assertSame(['advance' => 0, 'base' => 300000], $this->items($run));

        $id = collect($this->getJson("/api/hr/payroll/$run")->json('data.items'))->firstWhere('category', 'advance')['id'];
        $this->deleteJson("/api/hr/payroll/$run/items/$id")->assertOk();
        $this->assertSame(['advance' => 10000, 'base' => 300000], $this->items($run), 'Back to the calculated amount');
    }

    public function test_an_advance_cannot_be_repaid_twice_or_cancelled_after_it_was_repaid(): void
    {
        $voucher = $this->payAdvance(20000);
        $first   = $this->runPayroll(1);
        $second  = $this->runPayroll(2); // both drafts plan to take the same advance

        $this->postJson("/api/hr/payroll/$first/approve")->assertOk();
        $this->postJson("/api/hr/payroll/$second/approve")->assertJsonValidationErrors('advance');
        $this->postJson("/api/accounting/vouchers/$voucher/cancel")->assertJsonValidationErrors('status');
        $this->assertSame(0, $this->balance('1050'));

        $this->postJson("/api/hr/payroll/$second/recalculate")->assertOk();
        $this->postJson("/api/hr/payroll/$second/approve")->assertOk();
        $this->assertSource('payroll_run', $second, [['5020' => 300000, '1010' => -300000]]);

        $other = $this->payAdvance(5000);
        $this->postJson("/api/accounting/vouchers/$other/cancel")->assertOk();
    }

    public function test_recalculating_follows_the_data_and_keeps_what_was_added(): void
    {
        $run = $this->runPayroll(1);
        $this->addItem($run, 'bonus', 1000)->assertCreated();
        $this->employee->update(['base_salary' => 200000]);
        $this->settings(['social_insurance_rate' => 10]);

        $this->postJson("/api/hr/payroll/$run/recalculate")->assertOk();
        $this->assertSame(['base' => 200000, 'bonus' => 1000, 'insurance' => 20000], $this->items($run));

        $this->employee->update(['status' => 'terminated']);
        $this->postJson("/api/hr/payroll/$run/recalculate")->assertOk()->assertJsonCount(0, 'data.items');
    }

    public function test_changes_that_are_not_allowed(): void
    {
        $run   = $this->runPayroll(1);
        $base  = $this->getJson("/api/hr/payroll/$run")->json('data.items.0.id');
        $other = Employee::whereKeyNot($this->employee->id)->firstOrFail()->id;

        $this->addItem($run, 'penalty', 300001)->assertJsonValidationErrors('amount');
        $this->addItem($run, 'bonus', 0)->assertJsonValidationErrors('amount');
        $this->addItem($run, 'base', 100)->assertJsonValidationErrors('category');
        $this->addItem($run, 'bonus', 100, $other)->assertJsonValidationErrors('employee_id');
        $this->deleteJson("/api/hr/payroll/$run/items/$base")->assertJsonValidationErrors('item');
        $this->deleteJson("/api/hr/payroll/$run/items/999999")->assertNotFound();
        $this->putJson('/api/hr/payroll/settings', ['social_insurance_rate' => 101])->assertJsonValidationErrors('social_insurance_rate');
        $this->assertSame(['base' => 300000], $this->items($run));

        $this->postJson("/api/hr/payroll/$run/approve")->assertOk();
        $this->addItem($run, 'bonus', 100)->assertJsonValidationErrors('status');
        $this->postJson("/api/hr/payroll/$run/recalculate")->assertJsonValidationErrors('status');

        $this->actAs('accountant@erp.test');
        $this->getJson('/api/hr/payroll/settings')->assertForbidden();
        $this->actAs('hr@erp.test');
        $this->getJson('/api/hr/payroll/settings')->assertOk();
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private function settings(array $data): void
    {
        $this->putJson('/api/hr/payroll/settings', $data + [
            'social_insurance_rate' => 0, 'payroll_tax_rate' => 0, 'deduct_absences' => false, 'working_days_per_month' => 30,
        ])->assertOk()->assertJsonFragment($data);
    }

    private function absent(string $date): void
    {
        $this->postJson('/api/hr/attendance/manual', ['employee_id' => $this->employee->id, 'date' => $date, 'type' => 'absent'])->assertSuccessful();
    }

    private function payAdvance(int $amount): int
    {
        return $this->postJson('/api/accounting/vouchers', [
            'type' => 'payment', 'amount' => $amount, 'party_type' => 'employee', 'party_id' => $this->employee->id,
            'date' => now()->toDateString(), 'method' => 'cash', 'cash_account_id' => $this->account('1010'),
        ])->assertCreated()->json('data.id');
    }

    private function runPayroll(int $month): int
    {
        return $this->postJson('/api/hr/payroll/run', ['month' => $month, 'year' => 2026])->assertSuccessful()->json('data.id');
    }

    private function addItem(int $run, string $category, int $amount, ?int $employeeId = null)
    {
        return $this->postJson("/api/hr/payroll/$run/items", [
            'employee_id' => $employeeId ?? $this->employee->id, 'category' => $category, 'amount' => $amount,
        ]);
    }

    /** @return array<string, int> category => amount, sorted by category */
    private function items(int $run): array
    {
        return collect($this->getJson("/api/hr/payroll/$run")->json('data.items'))->pluck('amount', 'category')->sortKeys()->all();
    }
}
