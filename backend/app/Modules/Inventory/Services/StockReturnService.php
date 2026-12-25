<?php

namespace App\Modules\Inventory\Services;

use App\Base\BaseService;
use App\Modules\Inventory\Repositories\Interfaces\StockLayerRepositoryInterface;
use App\Modules\Inventory\Repositories\Interfaces\StockMovementRepositoryInterface;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Validation\ValidationException;

/** Moves goods at a cost that is already known, such as returned or manufactured ones, so stock value always matches account 1030. */
class StockReturnService extends BaseService
{
    public function __construct(
        private readonly StockLayerRepositoryInterface $layers,
        private readonly StockMovementRepositoryInterface $movements,
    ) {}

    /** Puts goods back in stock for exactly $cost cents in total. */
    public function receive(int $productId, int $warehouseId, int $qty, int $cost, string $date, int $companyId): void
    {
        foreach ($this->split($qty, $cost) as [$units, $costPerUnit]) {
            $this->layers->create([
                'company_id'    => $companyId,
                'product_id'    => $productId,
                'warehouse_id'  => $warehouseId,
                'qty_remaining' => $units,
                'cost_per_unit' => $costPerUnit,
                'date'          => $date,
            ]);
        }

        $this->move('in', $productId, $warehouseId, $qty, intdiv($cost, $qty), $date, $companyId);
    }

    /** The opposite of receive(), while the same goods are still in the warehouse. */
    public function takeBack(int $productId, int $warehouseId, int $qty, int $cost, string $date, int $companyId): void
    {
        foreach ($this->split($qty, $cost) as [$units, $costPerUnit]) {
            $layers = $this->layers->lockAtCost($productId, $warehouseId, $costPerUnit);
            if ($layers->sum('qty_remaining') < $units) {
                throw ValidationException::withMessages(['status' => __('Some of what was made has already left the warehouse, so this cannot be undone.')]);
            }
            $this->takeFrom($layers, $units);
        }

        $this->move('out', $productId, $warehouseId, $qty, intdiv($cost, $qty), $date, $companyId);
    }

    /** Takes goods out of the layers bought at $unitCost, which is what the vendor gives back for them. */
    public function sendBack(int $productId, int $warehouseId, int $qty, int $unitCost, string $date, int $companyId): void
    {
        $layers    = $this->layers->lockAtCost($productId, $warehouseId, $unitCost);
        $available = (int) $layers->sum('qty_remaining');

        if ($available < $qty) {
            throw ValidationException::withMessages([
                'lines' => __('Only :available of the goods bought at this cost are still in the warehouse; :qty cannot be returned.', ['available' => $available, 'qty' => $qty]),
            ]);
        }

        $this->takeFrom($layers, $qty);

        $this->move('out', $productId, $warehouseId, $qty, $unitCost, $date, $companyId);
    }

    /** 100 cents over 3 units is one unit at 34 and two at 33, so no cent is lost. @return array{int, int}[] units and the cost of each */
    private function split(int $qty, int $cost): array
    {
        $unitCost = intdiv($cost, $qty);
        $leftover = $cost % $qty;

        return array_filter([[$leftover, $unitCost + 1], [$qty - $leftover, $unitCost]], fn (array $part) => $part[0] > 0);
    }

    private function takeFrom(Collection $layers, int $qty): void
    {
        foreach ($layers as $layer) {
            $take = min($qty, $layer->qty_remaining);
            if ($take > 0) {
                $this->layers->take($layer, $take);
                $qty -= $take;
            }
        }
    }

    private function move(string $type, int $productId, int $warehouseId, int $qty, int $unitCost, string $date, int $companyId): void
    {
        $this->movements->create([
            'company_id'    => $companyId,
            'product_id'    => $productId,
            'warehouse_id'  => $warehouseId,
            'type'          => $type,
            'qty'           => $qty,
            'cost_per_unit' => $unitCost,
            'date'          => $date,
        ]);
    }
}
