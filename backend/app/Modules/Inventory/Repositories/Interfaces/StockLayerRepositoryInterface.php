<?php

namespace App\Modules\Inventory\Repositories\Interfaces;

use App\Modules\Inventory\Models\StockLayer;
use Illuminate\Database\Eloquent\Collection;

interface StockLayerRepositoryInterface
{
    public function create(array $data): StockLayer;
    public function lockAtCost(int $productId, int $warehouseId, int $unitCost): Collection;
    public function lowStock(int $limit): Collection;
    public function take(StockLayer $layer, int $qty): void;
}
