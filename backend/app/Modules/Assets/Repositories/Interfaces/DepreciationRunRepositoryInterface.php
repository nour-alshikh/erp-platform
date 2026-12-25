<?php

namespace App\Modules\Assets\Repositories\Interfaces;

use App\Base\ListsRecords;
use App\Modules\Assets\Models\DepreciationRun;
use Illuminate\Database\Eloquent\Model;

interface DepreciationRunRepositoryInterface extends ListsRecords
{
    /** With its lines and their assets. */
    public function findOrFail(int $id): DepreciationRun;

    /** The newest run that was not undone. */
    public function last(): ?DepreciationRun;

    /** @param array<int, int> $amounts asset id => cents */
    public function add(int $companyId, string $month, array $amounts): DepreciationRun;
    public function update(Model $run, array $data): Model;
}
