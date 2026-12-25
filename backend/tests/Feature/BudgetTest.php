<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Modules\Budgets\Models\Budget;
use App\Modules\Settings\Models\ActivityLog;
use App\Modules\Settings\Models\Branch;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\Concerns\ChecksAccounting;
use Tests\TestCase;

class BudgetTest extends TestCase
{
    use ChecksAccounting, RefreshDatabase;

    protected bool $seed = true;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo('2026-04-15');
        $this->actAs('admin@erp.test');
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    /** @param array<string, int|int[]> $plan account code => one amount for every month, or all twelve */
    private function lines(array $plan): array
    {
        return collect($plan)->map(fn ($amounts, $code) => [
            'account_id' => $this->account((string) $code), 'amounts' => is_array($amounts) ? $amounts : array_fill(0, 12, $amounts),
        ])->values()->all();
    }

    private function send(array $plan, array $data = []): TestResponse
    {
        return $this->postJson('/api/budgets', $data + ['year_start' => '2026-01-01', 'lines' => $this->lines($plan)]);
    }

    private function budget(array $plan, array $data = []): int
    {
        return $this->send($plan, $data)->assertCreated()->json('data.id');
    }

    /** Income (+) or an expense (−) in cash. */
    private function happened(string $code, string $date, int $amount, ?int $branch = null): void
    {
        $this->postJson('/api/accounting/vouchers', [
            'type' => $amount > 0 ? 'receipt' : 'payment', 'date' => $date, 'amount' => abs($amount), 'method' => 'cash',
            'cash_account_id' => $this->account('1010'), 'counter_account_id' => $this->account($code), 'branch_id' => $branch,
        ])->assertCreated();
    }

    private function report(array $query = []): array
    {
        return $this->getJson('/api/reports/budget?'.http_build_query($query))->assertOk()->json('data');
    }

    // ── Writing a budget ──────────────────────────────────────────────────────

    public function test_a_budget_is_saved_changed_and_deleted(): void
    {
        $rent = [...array_fill(0, 11, 100000), 150000];
        $id   = $this->budget(['4010' => 500000, '4030' => -10000, '5030' => $rent, '5020' => 0]);

        $this->getJson("/api/budgets/$id")->assertOk()
            ->assertJsonPath('data.year', '2026')->assertJsonPath('data.months.11', '2026-12')->assertJsonPath('data.branch', null)
            ->assertJsonPath('data.revenue', 5880000)->assertJsonPath('data.expenses', 1250000)->assertJsonPath('data.profit', 4630000)
            ->assertJsonCount(3, 'data.lines') // nothing was planned for 5020
            ->assertJsonPath('data.lines.2', ['account_id' => $this->account('5030'), 'amounts' => $rent]);

        $this->putJson("/api/budgets/$id", ['lines' => $this->lines(['5030' => 200000])])->assertOk()
            ->assertJsonPath('data.revenue', 0)->assertJsonPath('data.expenses', 2400000)->assertJsonCount(1, 'data.lines');
        $lines = ActivityLog::where('subject_type', 'budget')->where('event', 'updated')->get()->first(fn ($log) => isset($log->new['lines']));
        $this->assertSame(['5030 Rent Expense: 12 × 2,000.00'], $lines->new['lines']);
        $this->assertCount(3, $lines->old['lines']);

        $this->getJson('/api/budgets')->assertJsonCount(1, 'data')->assertJsonMissingPath('data.0.lines');
        $this->deleteJson("/api/budgets/$id")->assertNoContent();
        $this->getJson("/api/budgets/$id")->assertNotFound();
        $this->budget(['5030' => 1]); // the year is free again
    }

    public function test_there_is_one_budget_per_year_and_branch(): void
    {
        $branch = Branch::create(['name' => 'Cairo'])->id;
        $this->budget(['5030' => 100]);
        $this->send(['5030' => 100])->assertJsonValidationErrors('year_start');
        $this->budget(['5030' => 100], ['branch_id' => $branch]);
        $this->send(['5030' => 100], ['branch_id' => $branch])->assertJsonValidationErrors('year_start');
        $this->budget(['5030' => 100], ['year_start' => '2027-01-01']);

        // The financial year was changed to July: it would share months with what is there.
        Company::query()->update(['fiscal_year_start_month' => 7]);
        $this->send(['5030' => 100], ['year_start' => '2028-01-01'])->assertJsonValidationErrors('year_start');
        $this->send(['5030' => 100], ['year_start' => '2026-07-01'])->assertJsonValidationErrors('year_start');
        $id = $this->budget(['5030' => 100], ['year_start' => '2028-07-01']);
        $this->getJson("/api/budgets/$id")->assertJsonPath('data.year', '2028/2029')->assertJsonPath('data.months.0', '2028-07');

        $this->assertSame([$id], array_slice(array_column($this->getJson('/api/budgets')->json('data'), 'id'), 0, 1));
    }

    public function test_wrong_budgets_are_refused(): void
    {
        $this->send(['1010' => 100])->assertJsonValidationErrors('lines.0.account_id');
        $this->send(['5030' => 0])->assertJsonValidationErrors('lines');
        $this->send(['5030' => [1, 2, 3]])->assertJsonValidationErrors('lines.0.amounts');
        $this->send([], ['lines' => [...$this->lines(['5030' => 1]), ...$this->lines(['5030' => 2])]])->assertJsonValidationErrors('lines.0.account_id');
        $this->send(['5030' => 1], ['year_start' => '2026-02-01'])->assertJsonValidationErrors('year_start');
        $this->send(['5030' => 1], ['year_start' => 'x'])->assertJsonValidationErrors('year_start');
        $this->send(['5030' => 1], ['lines' => []])->assertJsonValidationErrors('lines');
        $this->assertSame(0, Budget::count());
    }

    public function test_last_year_is_offered_as_a_start(): void
    {
        $branch = Branch::create(['name' => 'Cairo'])->id;
        $this->happened('5030', '2025-01-31', -100000);
        $this->happened('5030', '2025-12-01', -120000, $branch);
        $this->happened('4010', '2025-03-10', 700000);
        $this->happened('5030', '2026-01-31', -999);
        $this->happened('5030', '2024-12-31', -999);

        $lines = $this->getJson('/api/budgets/suggestion?year_start=2026-01-01')->assertOk()->assertJsonCount(2, 'data')->json('data');
        $this->assertSame([$this->account('4010'), $this->account('5030')], array_column($lines, 'account_id'));
        $this->assertSame([100000, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 120000], $lines[1]['amounts']);

        $this->getJson("/api/budgets/suggestion?year_start=2026-01-01&branch_id=$branch")->assertJsonCount(1, 'data')->assertJsonPath('data.0.amounts.11', 120000);
        $this->getJson('/api/budgets/suggestion?year_start=2030-01-01')->assertJsonCount(0, 'data');
        $this->getJson('/api/budgets/suggestion')->assertJsonValidationErrors('year_start');
    }

    // ── Comparing ─────────────────────────────────────────────────────────────

    public function test_the_comparison_agrees_with_the_income_statement(): void
    {
        $this->assertNull($this->report()['budget']);
        $this->budget(['4010' => 500000, '5030' => 100000, '5020' => 50000]);
        $this->happened('4010', '2026-01-10', 900000);
        $this->happened('4010', '2026-03-31', 400000);
        $this->happened('5030', '2026-02-01', -330000);
        $this->happened('5010', '2026-02-05', -20000);  // not planned
        $this->happened('5030', '2026-04-10', -100000); // this month is not over, so it is left out at first
        $this->happened('4010', '2025-12-31', 1);

        $report = $this->report();
        $this->assertSame(['2026-01', '2026-03'], [$report['from'], $report['to']]);
        $rows = array_column($report['rows'], null, 'code');
        $this->assertSame(['4010', '5010', '5020', '5030'], array_map('strval', array_keys($rows)));
        $pick = fn (array $row) => [$row['budget'], $row['actual'], $row['difference'], $row['percent'], $row['is_good']];
        $this->assertEquals([1500000, 1300000, -200000, 86.7, false], $pick($rows['4010']));
        $this->assertEquals([0, 20000, 20000, null, false], $pick($rows['5010']));
        $this->assertFalse($rows['5010']['is_planned']);
        $this->assertEquals([150000, 0, -150000, 0, true], $pick($rows['5020']));
        $this->assertEquals([300000, 330000, 30000, 110, false], $pick($rows['5030']));
        $this->assertSame(1200000, $rows['5030']['year_budget']);
        $this->assertEquals([1050000, 950000, -100000, 90.5, false], $pick($report['totals']['profit']));

        $income = $this->getJson('/api/reports/income-statement?from=2026-01-01&to=2026-03-31')->json('data');
        $this->assertSame([$income['revenue'], $income['expenses'], $income['net_profit']], array_column($report['totals'], 'actual'));

        // The months add up to the year, whatever period is shown.
        $year = $this->report(['from_month' => '2026-01', 'to_month' => '2026-12']);
        $this->assertCount(12, $report['months']);
        $this->assertSame($report['months'], $year['months']);
        foreach (['revenue', 'expenses', 'profit'] as $total) {
            foreach (['budget', 'actual'] as $side) {
                $this->assertSame($year['totals'][$total][$side], array_sum(array_column(array_column($year['months'], $total), $side)));
            }
        }

        $april = $this->report(['from_month' => '2026-04', 'to_month' => '2026-04']);
        $this->assertSame(['4010', '5020', '5030'], array_column($april['rows'], 'code')); // 5010 was not used in April
        $this->getJson('/api/reports/budget?from_month=2026-04&to_month=2026-01')->assertStatus(422);
        $this->getJson('/api/reports/budget?budget_id=999999')->assertNotFound();

        $csv = $this->get('/api/exports/budget?format=csv&from_month=2026-01&to_month=2026-03')->assertOk()->streamedContent();
        $this->assertStringContainsString('Net profit', $csv);
        $this->assertStringContainsString('9500', $csv);
    }

    public function test_a_branch_is_compared_with_its_own_amounts(): void
    {
        [$cairo, $giza] = [Branch::create(['name' => 'Cairo'])->id, Branch::create(['name' => 'Giza'])->id];
        $company = $this->budget(['5030' => 100000]);
        $budget  = $this->budget(['5030' => 40000], ['branch_id' => $cairo]);
        $this->happened('5030', '2026-01-05', -30000, $cairo);
        $this->happened('5030', '2026-01-05', -50000, $giza);
        $this->happened('5030', '2026-01-05', -7000);

        $this->assertSame($company, $this->report()['budget']['id']);
        $this->assertSame(87000, $this->report()['totals']['expenses']['actual']);
        $this->assertSame([120000, 30000], array_values(array_slice($this->report(['budget_id' => $budget])['totals']['expenses'], 0, 2)));
    }

    public function test_a_year_that_has_not_begun_is_shown_whole(): void
    {
        $id = $this->budget(['5030' => 100], ['year_start' => '2027-01-01']);
        $report = $this->report();
        $this->assertSame([$id, '2027-01', '2027-12', 1200], [$report['budget']['id'], $report['from'], $report['to'], $report['totals']['expenses']['budget']]);

        $this->travelTo('2027-01-10');
        $this->assertSame('2027-01', $this->report()['to']);
        $this->travelTo('2029-01-10');
        $this->assertSame('2027-12', $this->report()['to']);
    }

    public function test_an_expense_over_its_budget_is_told(): void
    {
        $alerts = fn () => collect($this->getJson('/api/notifications')->assertOk()->json('data'))->where('type', 'over_budget')->values();
        $id = $this->budget(['4010' => 100, '5030' => 100000]);
        $this->happened('5030', '2026-04-10', -400000); // all of January to April
        $this->happened('4010', '2026-04-10', 900000);  // more income is not a problem
        $this->happened('5010', '2026-04-10', -100);    // nor is what was never planned
        $this->assertCount(0, $alerts());

        $this->happened('5030', '2026-04-11', -1);
        $alert = $alerts()->sole();
        $this->assertSame("over_budget:$id:{$this->account('5030')}:2026-04", $alert['key']);
        $this->assertSame([400000, 400001, null], [$alert['data']['budget'], $alert['data']['actual'], $alert['data']['branch']]);

        $this->travelTo('2026-05-01'); // the budget of May covers it
        $this->assertCount(0, $alerts());
        $this->actAs('hr@erp.test');
        $this->assertCount(0, $alerts());
    }

    // ── Who may ───────────────────────────────────────────────────────────────

    public function test_who_may_see_and_write_budgets(): void
    {
        $id = $this->budget(['5030' => 100]);

        $this->actAs('accountant@erp.test');
        $this->putJson("/api/budgets/$id", ['lines' => $this->lines(['5030' => 200])])->assertOk();

        $this->actAs('hr@erp.test');
        $this->getJson('/api/budgets')->assertForbidden();
        $this->getJson('/api/reports/budget')->assertForbidden();
        $this->send(['5030' => 100])->assertForbidden();
        $this->deleteJson("/api/budgets/$id")->assertForbidden();
        $this->get('/api/exports/budget')->assertForbidden();
    }
}
