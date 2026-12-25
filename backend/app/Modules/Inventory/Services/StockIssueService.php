<?php

namespace App\Modules\Inventory\Services;

use App\Base\BaseService;
use App\Jobs\Inventory\CheckLowStockJob;
use App\Modules\Inventory\Models\Product;
use App\Modules\Inventory\Repositories\Interfaces\StockLayerRepositoryInterface;
use App\Modules\Inventory\Repositories\Interfaces\StockMovementRepositoryInterface;
use Illuminate\Validation\ValidationException;

/** Takes goods out of stock, oldest first. */
class StockIssueService extends BaseService
{
    public function __construct(
        private readonly StockLayerRepositoryInterface $layers,
        private readonly StockMovementRepositoryInterface $movements,
    ) {}

    /** Returns what they cost, in cents. */
    public function issue(Product $product, int $warehouseId, int $qty, string $date, int $companyId): int
    {
        $layers    = $this->layers->lockAvailable($product->id, $warehouseId);
        $available = (int) $layers->sum('qty_remaining');

        if ($available < $qty) {
            throw ValidationException::withMessages([
                'lines' => __('Not enough :product in this warehouse. Available: :available, needed: :needed.', ['product' => $product->name, 'available' => $available, 'needed' => $qty]),
            ]);
        }

        $cost = 0;
        $left = $qty;
        foreach ($layers as $layer) {
            $take = min($left, $layer->qty_remaining);
            if ($take > 0) {
                $this->layers->take($layer, $take);
                $cost += $take * $layer->cost_per_unit;
                $left -= $take;
            }
        }

        $this->movements->create([
            'company_id'    => $companyId,
            'product_id'    => $product->id,
            'warehouse_id'  => $warehouseId,
            'type'          => 'out',
            'qty'           => $qty,
            'cost_per_unit' => intdiv($cost, $qty),
            'date'          => $date,
        ]);

        if ($available - $qty <= $product->reorder_point) {
            CheckLowStockJob::dispatch($product->id, $warehouseId, $available - $qty);
        }

        return $cost;
    }
}
