<?php

namespace App\Modules\Settings\Repositories\Interfaces;

use App\Modules\Settings\Models\Branch;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;

interface BranchRepositoryInterface
{
    public function all(): Collection;
    public function findOrFail(int $id): Branch;
    public function create(array $data): Model;
    public function update(Model $branch, array $data): Model;
    public function delete(Model $branch): bool;

    /** The branch a warehouse belongs to now, even when the warehouse was deleted. */
    public function ofWarehouse(int $warehouseId): ?int;
}
