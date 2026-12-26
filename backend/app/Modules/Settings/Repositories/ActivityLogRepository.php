<?php

namespace App\Modules\Settings\Repositories;

use App\Base\BaseRepository;
use App\Modules\Settings\Models\ActivityLog;
use App\Modules\Settings\Repositories\Interfaces\ActivityLogRepositoryInterface;

class ActivityLogRepository extends BaseRepository implements ActivityLogRepositoryInterface
{
    protected const WITH = ['user'];

    protected const SEARCH = ['label', 'user.name'];

    protected const FILTERS = ['event', 'subject_type', 'subject_id', 'user_id'];

    protected const DATE = 'created_at';

    protected const SORTS = ['created_at', 'user.name', 'event', 'subject_type'];

    public function __construct(ActivityLog $model)
    {
        parent::__construct($model);
    }
}
