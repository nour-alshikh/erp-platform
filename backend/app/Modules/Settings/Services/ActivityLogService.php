<?php

namespace App\Modules\Settings\Services;

use App\Base\BaseService;
use App\Modules\Settings\Repositories\Interfaces\ActivityLogRepositoryInterface;
use Illuminate\Pagination\LengthAwarePaginator;

class ActivityLogService extends BaseService
{
    public function __construct(private readonly ActivityLogRepositoryInterface $logs) {}

    public function list(array $filters = []): LengthAwarePaginator
    {
        return $this->logs->list($filters);
    }
}
