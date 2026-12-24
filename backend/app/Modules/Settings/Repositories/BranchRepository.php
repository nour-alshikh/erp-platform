<?php

namespace App\Modules\Settings\Repositories;

use App\Base\BaseRepository;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Settings\Models\Branch;
use App\Modules\Settings\Repositories\Interfaces\BranchRepositoryInterface;
use Illuminate\Database\Eloquent\Collection;

class BranchRepository extends BaseRepository implements BranchRepositoryInterface
{
    private const USED_BY = ['warehouses', 'employees'];

    public function __construct(Branch $model)
    {
        parent::__construct($model);
    }

    public function all(): Collection
    {
        return $this->model->withCount(self::USED_BY)->orderBy('name')->get();
    }

    public function findOrFail(int $id): Branch
    {
        return $this->model->withCount(self::USED_BY)->findOrFail($id);
    }

    public function ofWarehouse(int $warehouseId): ?int
    {
        return Warehouse::withTrashed()->whereKey($warehouseId)->value('branch_id');
    }
}
