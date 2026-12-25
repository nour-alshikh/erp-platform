<?php

namespace App\Modules\Budgets\Services;

use App\Base\BaseService;
use App\Modules\Budgets\Models\Budget;
use App\Modules\Budgets\Repositories\Interfaces\BudgetRepositoryInterface;
use App\Modules\Budgets\Resources\BudgetResource;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class BudgetService extends BaseService
{
    public function __construct(private readonly BudgetRepositoryInterface $budgets) {}

    public function list(): Collection
    {
        return $this->budgets->newestFirst();
    }

    public function show(int $id): BudgetResource
    {
        return new BudgetResource($this->budgets->findOrFail($id));
    }

    public function create(array $data, int $companyId): BudgetResource
    {
        $start  = CarbonImmutable::parse($data['year_start']);
        $branch = $data['branch_id'] ?? null;

        return DB::transaction(function () use ($data, $companyId, $start, $branch) {
            if ($this->budgets->overlaps($start, $branch)) {
                throw ValidationException::withMessages(['year_start' => __('There is already a budget for this year. Open it to change it.')]);
            }
            $budget = $this->budgets->create([
                'company_id' => $companyId, 'branch_id' => $branch, 'year_start' => $start->toDateString(), ...$this->totals($data['lines']),
            ]);
            $this->budgets->replaceLines($budget, $this->amounts($data['lines']));

            return $this->show($budget->id);
        });
    }

    public function update(int $id, array $data): BudgetResource
    {
        return DB::transaction(function () use ($id, $data) {
            $budget = $this->budgets->findOrFail($id);
            $before = $budget->activityLines();

            $this->budgets->update($budget, $this->totals($data['lines']));
            $this->budgets->replaceLines($budget, $this->amounts($data['lines']));
            $budget->logLineChanges($before);

            return $this->show($id);
        });
    }

    public function delete(int $id): void
    {
        DB::transaction(fn () => $this->budgets->deleteWithLines($this->budgets->findOrFail($id)));
    }

    /** What really happened in the year before, as a start for a new budget. @return array{account_id: int, amounts: int[]}[] */
    public function suggestion(int $companyId, string $yearStart, ?int $branchId): array
    {
        $last = new Budget(['year_start' => CarbonImmutable::parse($yearStart)->subYear()->toDateString()]);
        $rows = $this->budgets->actuals($companyId, $last->year_start->toDateString(), $last->yearEnd()->toDateString(), $branchId);

        return $rows->groupBy('account_id')->map(fn ($months, $account) => [
            'account_id' => $account,
            'amounts'    => array_map(fn (string $month) => $months->firstWhere('month', $month)->net ?? 0, $last->months()),
        ])->values()->all();
    }

    /** An account with nothing planned is left out. @return array<int, int[]> */
    private function amounts(array $lines): array
    {
        return collect($lines)->filter(fn (array $line) => array_filter($line['amounts']))->pluck('amounts', 'account_id')->all();
    }

    /** @return array{revenue: int, expenses: int} */
    private function totals(array $lines): array
    {
        $sum = fn (string $type) => collect($lines)->where('type', $type)->sum(fn (array $line) => array_sum($line['amounts']));

        return ['revenue' => $sum('income'), 'expenses' => $sum('expense')];
    }
}
