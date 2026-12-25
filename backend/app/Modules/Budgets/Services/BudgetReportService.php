<?php

namespace App\Modules\Budgets\Services;

use App\Base\BaseService;
use App\Helpers\BuiltinText;
use App\Modules\Budgets\Models\Budget;
use App\Modules\Budgets\Repositories\Interfaces\BudgetRepositoryInterface;
use App\Modules\Budgets\Resources\BudgetResource;
use Illuminate\Support\Collection;

/** Compares what was planned with what was posted. */
class BudgetReportService extends BaseService
{
    public function __construct(private readonly BudgetRepositoryInterface $budgets) {}

    /**
     * @param int|null $id the budget; null for the one of this year
     * @param string|null $from first month (2026-03), and $to the last; without them, the months that are over
     */
    public function compare(int $companyId, ?int $id = null, ?string $from = null, ?string $to = null): array
    {
        $all = $this->budgets->newestFirst();
        $id ??= $this->current($all)?->id;
        if (! $id) {
            return ['budgets' => [], 'budget' => null];
        }

        $budget = $this->budgets->findOrFail($id);
        $months = $budget->months();
        $first  = in_array($from, $months, true) ? $from : $months[0];
        $last   = in_array($to, $months, true) ? $to : $this->lastFinished($months);
        $period = array_values(array_filter($months, fn (string $month) => $month >= $first && $month <= max($first, $last)));

        $rows = $this->rows($companyId, $budget);
        $sum  = fn (array $amounts, array $of) => array_sum(array_intersect_key($amounts, array_flip($of)));

        $lines = $rows->map(fn (array $row) => [
            'account_id'  => $row['account_id'],
            'code'        => $row['code'],
            'name'        => $row['name'],
            'type'        => $row['type'],
            'year_budget' => array_sum($row['budget']),
            'is_planned'  => $row['is_planned'],
        ] + $this->difference($row['type'], $sum($row['budget'], $period), $sum($row['actual'], $period)))
            // What has no budget only matters in the months it was used.
            ->filter(fn (array $line) => $line['is_planned'] || $line['actual'] !== 0)->values();

        return [
            'budgets' => BudgetResource::collection($all),
            'budget'  => new BudgetResource($budget->unsetRelation('lines')),
            'from'    => $period[0],
            'to'      => end($period),
            'rows'    => $lines,
            'totals'  => $this->totals($lines->map(fn ($l) => [$l['type'], $l['budget'], $l['actual']])),
            'months'  => array_map(fn (string $month) => ['month' => $month] + $this->totals(
                $rows->map(fn ($r) => [$r['type'], $r['budget'][$month], $r['actual'][$month]])
            ), $months),
        ];
    }

    /**
     * Expense accounts that already went over what was planned from the start of the year to the end of this month.
     *
     * @return Collection<int, array{budget_id: int, account_id: int, account: string, branch: ?string, budget: int, actual: int, month: string}>
     */
    public function overspent(int $companyId): Collection
    {
        $now = now()->format('Y-m');

        return $this->budgets->newestFirst()
            ->filter(fn (Budget $budget) => in_array($now, $budget->months(), true))
            ->flatMap(function (Budget $budget) use ($companyId, $now) {
                $until = fn (array $amounts) => array_sum(array_filter($amounts, fn ($month) => $month <= $now, ARRAY_FILTER_USE_KEY));

                return $this->rows($companyId, $budget)
                    ->filter(fn (array $row) => $row['type'] === 'expense' && $row['is_planned'] && $until($row['actual']) > $until($row['budget']))
                    ->map(fn (array $row) => [
                        'budget_id' => $budget->id, 'account_id' => $row['account_id'], 'account' => $row['name'], 'branch' => $budget->branch?->name,
                        'budget' => $until($row['budget']), 'actual' => $until($row['actual']), 'month' => $now,
                    ]);
            })->values();
    }

    /** Every account that was planned or used in the year, by code. Amounts are keyed by month. */
    private function rows(int $companyId, Budget $budget): Collection
    {
        $budget->loadMissing('lines.account');
        $months   = $budget->months();
        $nothing  = array_fill_keys($months, 0);
        $planned  = $budget->amounts();
        $accounts = $budget->lines->pluck('account', 'account_id');
        $actuals  = $this->budgets->actuals($companyId, $budget->year_start->toDateString(), $budget->yearEnd()->toDateString(), $budget->branch_id)
            ->groupBy('account_id');

        return collect([...array_keys($planned), ...$actuals->keys()])->unique()->map(function (int $id) use ($months, $nothing, $planned, $accounts, $actuals) {
            $account = $accounts[$id] ?? $actuals[$id][0];

            return [
                'account_id' => $id,
                'code'       => $account->code,
                'name'       => BuiltinText::translate($account->name),
                'type'       => $account->type,
                'is_planned' => isset($planned[$id]),
                'budget'     => isset($planned[$id]) ? array_combine($months, $planned[$id]) : $nothing,
                'actual'     => array_merge($nothing, ($actuals[$id] ?? collect())->pluck('net', 'month')->all()),
            ];
        })->sortBy('code', SORT_STRING)->values();
    }

    /** @param Collection<int, array{string, int, int}> $rows type, budget, actual */
    private function totals(Collection $rows): array
    {
        $sum = fn (string $type, int $column) => $rows->where(0, $type)->sum($column);
        [$revenue, $revenueActual]   = [$sum('income', 1), $sum('income', 2)];
        [$expenses, $expensesActual] = [$sum('expense', 1), $sum('expense', 2)];

        return [
            'revenue'  => $this->difference('income', $revenue, $revenueActual),
            'expenses' => $this->difference('expense', $expenses, $expensesActual),
            'profit'   => $this->difference('income', $revenue - $expenses, $revenueActual - $expensesActual),
        ];
    }

    /** More income than planned is good, and more expenses is not. The percentage has no meaning without a positive budget. */
    private function difference(string $type, int $budget, int $actual): array
    {
        return [
            'budget'     => $budget,
            'actual'     => $actual,
            'difference' => $actual - $budget,
            'percent'    => $budget > 0 ? round($actual / $budget * 100, 1) : null,
            'is_good'    => $type === 'income' ? $actual >= $budget : $actual <= $budget,
        ];
    }

    /** The budget whose year has today, or else the newest. The whole company comes before its branches. */
    private function current(Collection $all): ?Budget
    {
        return $all->first(fn (Budget $budget) => in_array(now()->format('Y-m'), $budget->months(), true)) ?? $all->first();
    }

    /** An unfinished month would look better than it is. The first month if none is over, and all of a year that has not begun. */
    private function lastFinished(array $months): string
    {
        $now = now()->format('Y-m');
        if ($months[0] > $now) {
            return $months[11];
        }
        $finished = array_filter($months, fn (string $month) => $month < $now);

        return end($finished) ?: $months[0];
    }
}
