<?php

namespace App\Modules\Inventory\Repositories;

use App\Base\BaseRepository;
use App\Modules\Inventory\Models\StockMovement;
use App\Modules\Inventory\Repositories\Interfaces\StockMovementRepositoryInterface;
use Illuminate\Database\Eloquent\Collection;

class StockMovementRepository extends BaseRepository implements StockMovementRepositoryInterface
{
    protected const WITH = ['product', 'warehouse'];

    protected const SEARCH = ['product.name', 'product.sku'];

    protected const FILTERS = ['type', 'product_id', 'warehouse_id'];

    protected const DATE = 'date';

    protected const ORDER = ['date' => 'desc', 'id' => 'desc'];

    protected const SORTS = ['date', 'type', 'product.name', 'warehouse.name', 'qty', 'cost_per_unit'];

    public function __construct(StockMovement $model)
    {
        parent::__construct($model);
    }

    public function create(array $data): StockMovement
    {
        return $this->model->create($data);
    }

    public function forProduct(int $productId, int $warehouseId): Collection
    {
        return $this->model
            ->where('product_id', $productId)
            ->where('warehouse_id', $warehouseId)
            ->orderByDesc('date')
            ->get();
    }
}
