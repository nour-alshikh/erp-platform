<?php

namespace App\Modules\Inventory\Repositories\Interfaces;

use App\Base\ListsRecords;
use App\Modules\Inventory\Models\StockMovement;
use Illuminate\Database\Eloquent\Collection;

interface StockMovementRepositoryInterface extends ListsRecords
{
    public function create(array $data): StockMovement;
    public function forProduct(int $productId, int $warehouseId): Collection;
}
