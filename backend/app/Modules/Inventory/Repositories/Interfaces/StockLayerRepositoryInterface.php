<?php

namespace App\Modules\Inventory\Repositories\Interfaces;

use App\Modules\Inventory\Models\StockLayer;
use Illuminate\Database\Eloquent\Collection;

interface StockLayerRepositoryInterface
{
    public function create(array $data): StockLayer;
    public function lockAvailable(int $productId, int $warehouseId): Collection;
    /** Quantity and value in one warehouse, or in all of them. Keyed by product id. */
    public function onHand(array $productIds, ?int $warehouseId = null): Collection;
    /** What is in each warehouse, as product_id, warehouse_id and qty, with both loaded. Null means all products. */
    public function levels(?array $productIds = null): Collection;
    public function lockAtCost(int $productId, int $warehouseId, int $unitCost): Collection;
    public function lowStock(int $limit): Collection;
    public function take(StockLayer $layer, int $qty): void;
}
