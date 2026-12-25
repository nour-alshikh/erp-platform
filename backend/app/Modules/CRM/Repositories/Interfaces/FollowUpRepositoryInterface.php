<?php

namespace App\Modules\CRM\Repositories\Interfaces;

use App\Base\ListsRecords;
use App\Modules\CRM\Models\FollowUp;
use App\Modules\CRM\Models\Lead;
use App\Modules\CRM\Models\Opportunity;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;

interface FollowUpRepositoryInterface extends ListsRecords
{
    public function findOrFail(int $id): FollowUp;
    public function create(array $data): Model;
    public function update(Model $followUp, array $data): Model;
    public function delete(Model $followUp): bool;

    /** What is still to be done first, then the newest. An opportunity shows those of its lead too. */
    public function historyOf(Lead|Opportunity $subject): Collection;

    /** Nobody follows up what was lost. */
    public function dropPlanned(Lead|Opportunity $subject): void;
}
