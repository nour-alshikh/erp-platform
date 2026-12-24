<?php

namespace App\Modules\Inventory\Repositories;


use Illuminate\Database\Eloquent\Model;
use App\Base\BaseRepository;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Inventory\Repositories\Interfaces\WarehouseRepositoryInterface;
use Illuminate\Database\Eloquent\Collection;

class WarehouseRepository extends BaseRepository implements WarehouseRepositoryInterface
{
    public function __construct(Warehouse $model)
    {
        parent::__construct($model);
    }

    public function all(): Collection
    {
        return $this->model->with('branch')->get();
    }

    public function findOrFail(int $id): Warehouse
    {
        return $this->model->with('branch')->findOrFail($id);
    }

    public function create(array $data): Warehouse
    {
        return $this->model->create($data);
    }

    public function update(Model $warehouse, array $data): Warehouse
    {
        $warehouse->update($data);
        return $warehouse->fresh('branch');
    }

    public function delete(Model $warehouse): bool
    {
        return $warehouse->delete();
    }
}
