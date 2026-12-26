<?php

namespace App\Modules\HR\Repositories;

use Illuminate\Database\Eloquent\Model;
use App\Base\BaseRepository;
use App\Modules\HR\Models\Employee;
use App\Modules\HR\Repositories\Interfaces\EmployeeRepositoryInterface;
use Illuminate\Database\Eloquent\Collection;

class EmployeeRepository extends BaseRepository implements EmployeeRepositoryInterface
{
    protected const WITH = ['department', 'position', 'branch'];

    protected const SEARCH = ['name', 'national_id'];

    protected const FILTERS = ['status', 'department_id', 'branch_id'];

    protected const ORDER = ['name' => 'asc', 'id' => 'asc'];

    protected const SORTS = ['name', 'department.name', 'position.name', 'base_salary', 'status'];

    public function __construct(Employee $model)
    {
        parent::__construct($model);
    }

    public function findOrFail(int $id): Employee
    {
        return $this->model->with([...self::WITH, 'user'])->findOrFail($id);
    }

    public function create(array $data): Employee
    {
        return $this->model->create($data);
    }

    public function update(Model $employee, array $data): Employee
    {
        $employee->update($data);
        return $employee->fresh(self::WITH);
    }

    public function delete(Model $employee): bool
    {
        return $employee->delete();
    }

    public function byDepartment(int $departmentId): Collection
    {
        return $this->model->where('department_id', $departmentId)->get();
    }

    public function allActive(): Collection
    {
        return $this->model->where('status', 'active')->get();
    }
}
