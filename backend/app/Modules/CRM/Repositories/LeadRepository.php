<?php

namespace App\Modules\CRM\Repositories;

use App\Base\BaseRepository;
use App\Modules\CRM\Models\Lead;
use App\Modules\CRM\Repositories\Interfaces\LeadRepositoryInterface;

class LeadRepository extends BaseRepository implements LeadRepositoryInterface
{
    protected const WITH = ['assignedTo', 'customer'];

    protected const SEARCH = ['name', 'company_name', 'phone', 'email'];

    protected const FILTERS = ['status', 'source', 'assigned_to'];

    protected const DATE = 'created_at';

    protected const SORTS = ['name', 'company_name', 'phone', 'source', 'status', 'assignedTo.name', 'created_at'];

    public function __construct(Lead $model)
    {
        parent::__construct($model);
    }

    public function findOrFail(int $id): Lead
    {
        return $this->model->with([...self::WITH, 'opportunities.assignedTo', 'opportunities.customer', 'opportunities.lead'])->findOrFail($id);
    }

    public function lock(int $id): Lead
    {
        return $this->model->lockForUpdate()->findOrFail($id);
    }

    public function giveOpportunitiesTo(Lead $lead, int $customerId): void
    {
        $lead->opportunities()->whereNull('customer_id')->update(['customer_id' => $customerId]);
    }
}
