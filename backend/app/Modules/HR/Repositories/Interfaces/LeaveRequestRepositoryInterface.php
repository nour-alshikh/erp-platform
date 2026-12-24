<?php

namespace App\Modules\HR\Repositories\Interfaces;

use App\Base\ListsRecords;
use App\Modules\HR\Models\LeaveRequest;

interface LeaveRequestRepositoryInterface extends ListsRecords
{
    public function findOrFail(int $id): LeaveRequest;
    public function create(array $data): LeaveRequest;
    public function update(LeaveRequest $leaveRequest, array $data): LeaveRequest;
}
