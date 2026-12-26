<?php

namespace App\Modules\HR\Repositories;

use Illuminate\Database\Eloquent\Model;
use App\Base\BaseRepository;
use App\Modules\HR\Models\PayrollItem;
use App\Modules\HR\Models\PayrollRun;
use App\Modules\HR\Repositories\Interfaces\PayrollRunRepositoryInterface;
use Illuminate\Database\Eloquent\Collection;

class PayrollRunRepository extends BaseRepository implements PayrollRunRepositoryInterface
{
    protected const FILTERS = ['status', 'year'];

    protected const ORDER = ['year' => 'desc', 'month' => 'desc'];

    protected const SORTS = [
        'status',
        'period' => 'year * 100 + month',
    ];

    public function __construct(PayrollRun $model)
    {
        parent::__construct($model);
    }

    public function findOrFail(int $id): PayrollRun
    {
        return $this->model->with(['payrollItems.employee'])->findOrFail($id);
    }

    public function create(array $data): PayrollRun
    {
        return $this->model->create($data);
    }

    public function update(Model $run, array $data): PayrollRun
    {
        $run->update($data);
        return $run->fresh();
    }

    public function lock(int $id): PayrollRun
    {
        return $this->model->lockForUpdate()->findOrFail($id);
    }

    public function items(PayrollRun $run, ?int $employeeId = null): Collection
    {
        return $run->payrollItems()->with('employee')
            ->when($employeeId, fn ($q) => $q->where('employee_id', $employeeId))->get();
    }

    public function addItem(PayrollRun $run, array $data): PayrollItem
    {
        return $run->payrollItems()->create($data + ['company_id' => $run->company_id]);
    }

    /** Only drafts are recalculated and nothing refers to their items, so they are really deleted. */
    public function removeItems(PayrollRun $run, array $conditions): void
    {
        $run->payrollItems()->where($conditions)->forceDelete();
    }

    /** Deleted through the model, so the activity log records it. */
    public function removeItem(PayrollItem $item): void
    {
        $item->forceDelete();
    }

    public function removeOtherEmployees(PayrollRun $run, array $employeeIds): void
    {
        $run->payrollItems()->whereNotIn('employee_id', $employeeIds)->forceDelete();
    }

    public function forMonthYear(int $month, int $year): ?PayrollRun
    {
        return $this->model->where('month', $month)->where('year', $year)->first();
    }
}
