<?php

namespace App\Modules\Budgets\Repositories;

use App\Base\BaseRepository;
use App\Modules\Budgets\Models\Budget;
use App\Modules\Budgets\Models\BudgetLine;
use App\Modules\Budgets\Repositories\Interfaces\BudgetRepositoryInterface;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Collection as Rows;
use Illuminate\Support\Facades\DB;

class BudgetRepository extends BaseRepository implements BudgetRepositoryInterface
{
    public function __construct(Budget $model)
    {
        parent::__construct($model);
    }

    public function newestFirst(): Collection
    {
        return $this->model->with('branch')->orderByDesc('year_start')->orderByRaw('branch_id IS NOT NULL')->orderBy('branch_id')->get();
    }

    public function findOrFail(int $id): Budget
    {
        return $this->model->with(['branch', 'lines.account'])->findOrFail($id);
    }

    public function overlaps(CarbonInterface $yearStart, ?int $branchId): bool
    {
        // Locked, so two people cannot add the same budget at once.
        return $this->model->where('branch_id', $branchId)
            ->where('year_start', '>', $yearStart->copy()->subYear()->toDateString())
            ->where('year_start', '<', $yearStart->copy()->addYear()->toDateString())
            ->lockForUpdate()->get(['id'])->isNotEmpty();
    }

    public function replaceLines(Budget $budget, array $amounts): void
    {
        // Really deleted: the activity log keeps what they were.
        $budget->lines()->withTrashed()->forceDelete();

        $rows = [];
        foreach ($amounts as $accountId => $months) {
            foreach ($months as $i => $amount) {
                $rows[] = [
                    'company_id' => $budget->company_id, 'budget_id' => $budget->id, 'account_id' => $accountId,
                    'month' => $budget->year_start->addMonths($i)->toDateString(), 'amount' => $amount,
                    'created_at' => now(), 'updated_at' => now(),
                ];
            }
        }
        foreach (array_chunk($rows, 500) as $chunk) {
            BudgetLine::insert($chunk);
        }
    }

    public function deleteWithLines(Budget $budget): void
    {
        $budget->lines()->delete();
        $budget->delete();
    }

    public function actuals(int $companyId, string $from, string $to, ?int $branchId): Rows
    {
        // The same lines as the income statement, so the two always agree.
        return DB::table('journal_lines')
            ->join('accounts', 'journal_lines.account_id', '=', 'accounts.id')
            ->join('journal_entries', 'journal_lines.journal_entry_id', '=', 'journal_entries.id')
            ->where('journal_entries.status', 'posted')
            ->whereNull('journal_lines.deleted_at')
            ->where('journal_entries.company_id', $companyId)
            ->whereIn('accounts.type', ['income', 'expense'])
            ->whereBetween('journal_entries.date', [$from, $to])
            ->when($branchId, fn ($q) => $q->where('journal_lines.branch_id', $branchId))
            ->groupByRaw("accounts.id, accounts.code, accounts.name, accounts.type, DATE_FORMAT(journal_entries.date, '%Y-%m')")
            ->orderBy('accounts.code')
            ->selectRaw("accounts.id as account_id, accounts.code, accounts.name, accounts.type,
                DATE_FORMAT(journal_entries.date, '%Y-%m') as month, SUM(debit) as debit, SUM(credit) as credit")
            ->get()
            ->each(function ($row) {
                $row->net = ((int) $row->credit - (int) $row->debit) * ($row->type === 'income' ? 1 : -1);
            });
    }
}
