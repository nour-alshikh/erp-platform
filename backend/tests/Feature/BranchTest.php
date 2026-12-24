<?php

namespace Tests\Feature;

use App\Modules\Accounting\Models\JournalLine;
use App\Modules\HR\Models\Employee;
use App\Modules\Inventory\Models\Warehouse;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Tests\Concerns\ChecksAccounting;
use Tests\Concerns\CreatesDocuments;
use Tests\TestCase;

class BranchTest extends TestCase
{
    use ChecksAccounting, CreatesDocuments, RefreshDatabase;

    protected string $seeder = DatabaseSeeder::class;

    private int $cairo;

    private int $giza;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutMiddleware(ThrottleRequests::class);
        $this->actAs('admin@erp.test');
        [$this->cairo, $this->giza] = [$this->branch('Cairo'), $this->branch('Giza')];
        $this->putJson('/api/inventory/warehouses/'.Warehouse::firstOrFail()->id, ['branch_id' => $this->cairo])
            ->assertOk()->assertJsonPath('data.branch.name', 'Cairo');
    }

    public function test_branches_are_managed_from_the_settings(): void
    {
        $this->postJson('/api/settings/branches', ['name' => 'Cairo'])->assertJsonValidationErrors('name');
        $this->putJson("/api/settings/branches/{$this->giza}", ['name' => 'Giza', 'phone' => '010'])->assertOk()->assertJsonPath('data.phone', '010');
        $this->getJson('/api/settings/branches')->assertJsonCount(2, 'data')->assertJsonPath('data.0.warehouses_count', 1);

        $this->deleteJson("/api/settings/branches/{$this->cairo}")->assertJsonValidationErrors('branch');
        $this->deleteJson("/api/settings/branches/{$this->giza}")->assertNoContent();
        $this->branch('Giza'); // the name is free again

        $this->actAs('hr@erp.test');
        $this->getJson('/api/settings/branches')->assertOk(); // the employee form needs the list
        $this->postJson('/api/settings/branches', ['name' => 'x'])->assertForbidden();
    }

    public function test_every_document_goes_to_the_branch_of_its_warehouse(): void
    {
        $this->stockIn();
        $invoice = $this->createInvoice($this->createCustomer());
        $this->confirmInvoice($invoice)->assertOk();
        $sale = $this->sell($this->openSession(0), 2, 7000, [['method' => 'cash', 'amount' => 14000]])->assertCreated()->json('data');
        $this->stock('out', ['qty' => 1]);
        $this->assertSame([$this->cairo], JournalLine::distinct()->pluck('branch_id')->all());

        // Goods come back to the warehouse of another branch. The sale is still taken off the branch that made it.
        $other = Warehouse::orderByDesc('id')->firstOrFail();
        $other->update(['branch_id' => $this->giza]);
        $this->postJson('/api/sales/returns', [
            'invoice_id' => $invoice->id, 'date' => now()->toDateString(), 'warehouse_id' => $other->id,
            'lines'      => [['invoice_line_id' => $invoice->lines()->value('id'), 'qty' => 1]],
        ])->assertCreated();
        $this->postJson("/api/pos/transactions/{$sale['id']}/void")->assertOk();
        $this->assertSame([$this->cairo], JournalLine::distinct()->pluck('branch_id')->all());

        // Cost of the unit taken out by hand is all that is left.
        $this->assertSame([0, 5000], array_values(collect($this->statement(['branch_id' => $this->cairo]))->only(['revenue', 'expenses'])->all()));
        $this->assertSame([0, 0], array_values(collect($this->statement(['branch_id' => $this->giza]))->only(['revenue', 'expenses'])->all()));
        $this->assertJournalsBalanced();
    }

    public function test_the_income_statement_of_the_branches_adds_up_to_the_company(): void
    {
        $this->stockIn();
        $this->confirmInvoice($this->createInvoice($this->createCustomer(), 9000))->assertOk();
        $voucher = $this->rent(2000, $this->giza);
        $this->rent(300, null);

        $all = $this->statement();
        $this->assertSame([
            ['Cairo', 9000, 5000, 4000], ['Giza', 0, 2000, -2000], ['No branch', 0, 300, -300],
        ], array_map(fn ($b) => [$b['name'], $b['revenue'], $b['expenses'], $b['net_profit']], $all['branches']));
        $this->assertSame([9000, 7300, 1700], [$all['revenue'], $all['expenses'], $all['net_profit']]);
        $this->assertSame(2000, $this->statement(['branch_id' => $this->giza])['expenses']);
        $this->assertSame(300, $this->statement(['branch_id' => 'none'])['expenses']);

        $csv = $this->get("/api/exports/income-statement?format=csv&branch_id={$this->giza}")->assertOk()->streamedContent();
        $this->assertStringContainsString('20.00', $csv);
        $this->assertStringNotContainsString('90.00', $csv);

        // Cancelling takes the amount off the same branch.
        $this->assertSame('Giza', $voucher['branch']['name']);
        $this->postJson("/api/accounting/vouchers/{$voucher['id']}/cancel", ['date' => now()->toDateString()])->assertOk();
        $this->assertSame(0, $this->statement(['branch_id' => $this->giza])['expenses']);
    }

    public function test_a_company_without_branches_sees_nothing_about_them(): void
    {
        Warehouse::query()->update(['branch_id' => null]);
        $this->rent(300, null);
        $this->assertSame([], $this->statement()['branches']);
    }

    public function test_salaries_are_shared_between_the_branches_of_the_employees(): void
    {
        [$alice, $bob] = Employee::orderBy('id')->get()->all(); // 700000 and 500000
        $this->putJson("/api/hr/employees/{$alice->id}", ['branch_id' => $this->cairo])->assertOk()->assertJsonPath('data.branch.name', 'Cairo');
        Employee::create(['name' => 'Carol', 'base_salary' => 100000, 'status' => 'active', 'branch_id' => $this->giza]);
        $this->getJson("/api/hr/employees?branch_id={$this->giza}")->assertJsonCount(1, 'data');
        $this->assertNull($bob->branch_id);

        $run = $this->postJson('/api/hr/payroll/run', ['month' => 3, 'year' => 2026])->assertSuccessful()->json('data.id');
        $this->postJson("/api/hr/payroll/$run/approve", ['paid_from' => 'bank'])->assertOk();

        $march    = ['from' => '2026-03-01', 'to' => '2026-03-31'];
        $expenses = array_map(fn ($b) => [$b['name'], $b['expenses']], $this->statement($march)['branches']);
        $this->assertSame([['Cairo', 700000], ['Giza', 100000], ['No branch', 500000]], $expenses);
        $this->assertSame(1300000, $this->statement($march)['expenses']);
        $this->assertJournalsBalanced();
    }

    public function test_a_manual_entry_can_belong_to_a_branch(): void
    {
        $data  = ['date' => now()->toDateString(), 'branch_id' => $this->giza, 'lines' => [
            ['account_id' => $this->account('5030'), 'debit' => 100, 'credit' => 0], ['account_id' => $this->account('1010'), 'debit' => 0, 'credit' => 100],
        ]];
        $entry = $this->postJson('/api/accounting/journal-entries', $data)->assertCreated()->assertJsonPath('data.lines.0.branch.name', 'Giza')->json('data.id');

        // An edit that does not mention the branch keeps it.
        unset($data['branch_id']);
        $this->putJson("/api/accounting/journal-entries/$entry", $data)->assertOk()->assertJsonPath('data.lines.1.branch.name', 'Giza');
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private function branch(string $name): int
    {
        return $this->postJson('/api/settings/branches', ['name' => $name])->assertCreated()->json('data.id');
    }

    private function rent(int $amount, ?int $branch): array
    {
        return $this->postJson('/api/accounting/vouchers', [
            'type' => 'payment', 'date' => now()->toDateString(), 'amount' => $amount, 'method' => 'cash', 'branch_id' => $branch,
            'cash_account_id' => $this->account('1010'), 'counter_account_id' => $this->account('5030'),
        ])->assertCreated()->json('data');
    }

    private function statement(array $query = []): array
    {
        return $this->getJson('/api/reports/income-statement?'.http_build_query($query))->assertOk()->json('data');
    }
}
