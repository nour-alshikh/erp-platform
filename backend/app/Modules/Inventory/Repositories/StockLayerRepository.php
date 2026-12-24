<?php

namespace App\Modules\Inventory\Repositories;

use App\Base\BaseRepository;
use App\Modules\Inventory\Models\StockLayer;
use App\Modules\Inventory\Repositories\Interfaces\StockLayerRepositoryInterface;
use Illuminate\Database\Eloquent\Collection;

class StockLayerRepository extends BaseRepository implements StockLayerRepositoryInterface
{
    public function __construct(StockLayer $model)
    {
        parent::__construct($model);
    }

    public function create(array $data): StockLayer
    {
        return $this->model->create($data);
    }

    /** Layers with stock left that were bought at exactly this cost, oldest first. */
    public function lockAtCost(int $productId, int $warehouseId, int $unitCost): Collection
    {
        return $this->model->where('product_id', $productId)
            ->where('warehouse_id', $warehouseId)
            ->where('cost_per_unit', $unitCost)
            ->where('qty_remaining', '>', 0)
            ->orderBy('date')->orderBy('id')
            ->lockForUpdate()
            ->get();
    }

    public function take(StockLayer $layer, int $qty): void
    {
        $layer->decrement('qty_remaining', $qty);
    }
}
