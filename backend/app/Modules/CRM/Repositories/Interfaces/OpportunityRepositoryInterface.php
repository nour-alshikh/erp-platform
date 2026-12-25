<?php

namespace App\Modules\CRM\Repositories\Interfaces;

use App\Base\ListsRecords;
use App\Modules\CRM\Models\Opportunity;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Collection;

interface OpportunityRepositoryInterface extends ListsRecords
{
    /** With its lead, customer and quotations. */
    public function findOrFail(int $id): Opportunity;
    public function lock(int $id): Opportunity;
    public function create(array $data): Model;
    public function update(Model $opportunity, array $data): Model;
    public function delete(Model $opportunity): bool;

    /** Did a quotation of it become a sales order? */
    public function isOrdered(Opportunity $opportunity): bool;

    /**
     * Count and amount of each stage. Closed ones only from the given date on.
     *
     * @return Collection<string, Opportunity> by stage, with count and amount
     */
    public function stages(string $closedFrom, ?int $userId): Collection;
}
