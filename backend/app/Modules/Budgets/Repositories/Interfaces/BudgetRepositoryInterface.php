<?php

namespace App\Modules\Budgets\Repositories\Interfaces;

use App\Modules\Budgets\Models\Budget;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Collection as Rows;

interface BudgetRepositoryInterface
{
    /** Newest year first, and the whole company before its branches. */
    public function newestFirst(): Collection;

    /** With its lines and their accounts. */
    public function findOrFail(int $id): Budget;

    /** Is there a budget of the same branch (null: the whole company) whose year shares a month with this one? */
    public function overlaps(CarbonInterface $yearStart, ?int $branchId): bool;

    public function create(array $data): Model;
    public function update(Model $budget, array $data): Model;

    /** @param array<int, int[]> $amounts account id => twelve amounts */
    public function replaceLines(Budget $budget, array $amounts): void;

    public function deleteWithLines(Budget $budget): void;

    /**
     * What was posted to income and expense accounts, one row per account and month.
     *
     * @return Rows<int, object{account_id: int, code: string, name: string, type: string, month: string, net: int}>
     */
    public function actuals(int $companyId, string $from, string $to, ?int $branchId): Rows;
}
