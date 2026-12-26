<?php

namespace App\Modules\CRM\Repositories;

use App\Base\BaseRepository;
use App\Modules\CRM\Models\Opportunity;
use App\Modules\CRM\Repositories\Interfaces\OpportunityRepositoryInterface;
use Illuminate\Support\Collection;

class OpportunityRepository extends BaseRepository implements OpportunityRepositoryInterface
{
    protected const WITH = ['assignedTo', 'customer', 'lead'];

    protected const SEARCH = ['title', 'customer.name', 'lead.name', 'lead.company_name'];

    protected const NUMBER_PREFIX = 'OP';

    protected const FILTERS = ['stage', 'assigned_to', 'customer_id', 'lead_id'];

    protected const DATE = 'expected_on';

    protected const SORTS = ['title', 'stage', 'expected_on', 'assignedTo.name', 'amount'];

    public function __construct(Opportunity $model)
    {
        parent::__construct($model);
    }

    public function findOrFail(int $id): Opportunity
    {
        return $this->model->with([...self::WITH, 'quotations.salesOrder'])->findOrFail($id);
    }

    public function lock(int $id): Opportunity
    {
        return $this->model->lockForUpdate()->findOrFail($id);
    }

    public function isOrdered(Opportunity $opportunity): bool
    {
        return $opportunity->quotations()->whereHas('salesOrder')->exists();
    }

    public function stages(string $closedFrom, ?int $userId): Collection
    {
        return $this->model->newQuery()
            ->when($userId, fn ($q) => $q->where('assigned_to', $userId))
            ->where(fn ($q) => $q->whereIn('stage', Opportunity::OPEN)->orWhere('closed_on', '>=', $closedFrom))
            ->groupBy('stage')
            ->selectRaw('stage, COUNT(*) as count, SUM(amount) as amount')
            ->get()->keyBy('stage');
    }
}
