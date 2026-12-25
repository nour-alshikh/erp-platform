<?php

namespace App\Modules\CRM\Repositories\Interfaces;

use App\Base\ListsRecords;
use App\Modules\CRM\Models\Lead;
use Illuminate\Database\Eloquent\Model;

interface LeadRepositoryInterface extends ListsRecords
{
    /** With its opportunities and follow-ups. */
    public function findOrFail(int $id): Lead;
    public function lock(int $id): Lead;
    public function create(array $data): Model;
    public function update(Model $lead, array $data): Model;
    public function delete(Model $lead): bool;

    /** The opportunities of a lead that became a customer are now of that customer. */
    public function giveOpportunitiesTo(Lead $lead, int $customerId): void;
}
