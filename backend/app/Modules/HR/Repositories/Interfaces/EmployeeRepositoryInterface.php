<?php

namespace App\Modules\HR\Repositories\Interfaces;

use App\Base\ListsRecords;
use App\Modules\HR\Models\Employee;
use Illuminate\Database\Eloquent\Collection;

interface EmployeeRepositoryInterface extends ListsRecords
{
    public function findOrFail(int $id): Employee;
    public function create(array $data): Employee;
    public function update(Employee $employee, array $data): Employee;
    public function delete(Employee $employee): bool;
    public function byDepartment(int $departmentId): Collection;
    public function allActive(): Collection;
}
