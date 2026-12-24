<?php

namespace App\Modules\HR\Repositories\Interfaces;

use App\Base\ListsRecords;
use App\Modules\HR\Models\PayrollItem;
use App\Modules\HR\Models\PayrollRun;
use Illuminate\Database\Eloquent\Collection;

interface PayrollRunRepositoryInterface extends ListsRecords
{
    public function findOrFail(int $id): PayrollRun;
    public function create(array $data): PayrollRun;
    public function update(PayrollRun $run, array $data): PayrollRun;
    public function lock(int $id): PayrollRun;
    public function items(PayrollRun $run, ?int $employeeId = null): Collection;
    public function addItem(PayrollRun $run, array $data): PayrollItem;
    public function removeItems(PayrollRun $run, array $conditions): void;
    public function removeItem(PayrollItem $item): void;
    public function removeOtherEmployees(PayrollRun $run, array $employeeIds): void;
    public function forMonthYear(int $month, int $year): ?PayrollRun;
}
