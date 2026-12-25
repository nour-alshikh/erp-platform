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

    /** Layers with stock left, oldest first. */
    public function lockAvailable(int $productId, int $warehouseId): Collection
    {
        return $this->model->where('product_id', $productId)
            ->where('warehouse_id', $warehouseId)
            ->where('qty_remaining', '>', 0)
            ->orderBy('date')->orderBy('id')
            ->lockForUpdate()
            ->get();
    }

    public function onHand(array $productIds, ?int $warehouseId = null): Collection
    {
        return $this->model->whereIn('product_id', $productIds)
            ->when($warehouseId, fn ($q) => $q->where('warehouse_id', $warehouseId))
            ->groupBy('product_id')
            ->selectRaw('product_id, SUM(qty_remaining) as qty, SUM(qty_remaining * cost_per_unit) as value')
            ->get()->keyBy('product_id');
    }

    public function levels(?array $productIds = null): Collection
    {
        return $this->model->with(['product', 'warehouse'])
            ->when($productIds !== null, fn ($q) => $q->whereIn('product_id', $productIds))
            ->groupBy('product_id', 'warehouse_id')
            ->having('qty', '>', 0)
            ->selectRaw('product_id, warehouse_id, SUM(qty_remaining) as qty')
            ->get();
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

    /** Products at or under their reorder point, per warehouse, lowest first. */
    public function lowStock(int $limit): Collection
    {
        return $this->model->newQuery()
            ->join('products', 'stock_layers.product_id', '=', 'products.id')
            ->join('warehouses', 'stock_layers.warehouse_id', '=', 'warehouses.id')
            ->whereNull('products.deleted_at')
            ->whereNull('warehouses.deleted_at')
            ->groupBy('stock_layers.product_id', 'stock_layers.warehouse_id', 'products.name', 'products.reorder_point', 'warehouses.name')
            ->havingRaw('SUM(stock_layers.qty_remaining) <= products.reorder_point')
            ->orderByRaw('SUM(stock_layers.qty_remaining)')
            ->limit($limit)
            ->selectRaw('stock_layers.product_id, stock_layers.warehouse_id, products.name as product_name, products.reorder_point, warehouses.name as warehouse_name, CAST(SUM(stock_layers.qty_remaining) AS SIGNED) as qty')
            ->get();
    }

    public function take(StockLayer $layer, int $qty): void
    {
        $layer->decrement('qty_remaining', $qty);
    }
}
