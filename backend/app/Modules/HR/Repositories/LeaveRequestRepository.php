<?php

namespace App\Modules\HR\Repositories;

use Illuminate\Database\Eloquent\Model;
use App\Base\BaseRepository;
use App\Modules\HR\Models\LeaveRequest;
use App\Modules\HR\Repositories\Interfaces\LeaveRequestRepositoryInterface;

class LeaveRequestRepository extends BaseRepository implements LeaveRequestRepositoryInterface
{
    protected const WITH = ['employee', 'leaveType'];

    protected const SEARCH = ['employee.name', 'notes'];

    protected const FILTERS = ['status', 'leave_type_id', 'employee_id'];

    protected const DATE = 'from_date';

    protected const SORTS = ['employee.name', 'leaveType.name', 'from_date', 'to_date', 'status'];

    public function __construct(LeaveRequest $model)
    {
        parent::__construct($model);
    }

    public function findOrFail(int $id): LeaveRequest
    {
        return $this->model->with(['employee', 'leaveType', 'approvedBy'])->findOrFail($id);
    }

    public function create(array $data): LeaveRequest
    {
        return $this->model->create($data);
    }

    public function update(Model $leaveRequest, array $data): LeaveRequest
    {
        $leaveRequest->update($data);
        return $leaveRequest->fresh(['employee', 'leaveType']);
    }
}
