<?php

namespace App\Modules\Manufacturing\Services;

use App\Base\BaseService;
use App\Modules\Inventory\Repositories\Interfaces\StockLayerRepositoryInterface;
use App\Modules\Manufacturing\Models\ManufacturingOrder;
use App\Modules\Manufacturing\Repositories\Interfaces\ManufacturingOrderRepositoryInterface;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

/**
 * Materials that planned orders keep for themselves. Nothing is stored: they are the lines of those orders,
 * so finishing or cancelling an order releases them. Between orders, the first one made is served first.
 */
class ReservationService extends BaseService
{
    public function __construct(
        private readonly StockLayerRepositoryInterface $layers,
        private readonly ManufacturingOrderRepositoryInterface $orders,
    ) {}

    /** What each warehouse has: `qty`, how much of it is `reserved`, and the `free` rest. Only of these products, or of all. */
    public function levels(?array $productIds = null): Collection
    {
        $reserved = $this->orders->reserved($productIds)->keyBy(fn ($row) => "$row->product_id-$row->warehouse_id");

        return $this->layers->levels($productIds)->each(function ($level) use ($reserved) {
            $level->qty      = (int) $level->qty;
            $level->reserved = min($level->qty, (int) ($reserved["$level->product_id-$level->warehouse_id"]->qty ?? 0));
            $level->free     = $level->qty - $level->reserved;
        });
    }

    /** Sets on each line what its warehouse has, and how much of that this order may use. */
    public function fillLines(ManufacturingOrder $order): void
    {
        $productIds = $order->lines->pluck('product_id')->all();
        $stock      = $this->layers->onHand($productIds, $order->warehouse_id);
        $reserved   = $this->reservedFrom($productIds, $order->warehouse_id, $order);

        foreach ($order->lines as $line) {
            $line->on_hand   = (int) ($stock[$line->product_id]->qty ?? 0);
            $line->available = max(0, $line->on_hand - (int) ($reserved[$line->product_id] ?? 0));
        }
    }

    /**
     * Stops goods from leaving when orders need them. Call it inside the transaction, just before taking the goods.
     * When the warehouse does not have them at all, whoever takes them says so.
     *
     * @param  ?ManufacturingOrder  $order  the order that takes them, if it is one
     */
    public function assertFree(int $productId, int $warehouseId, int $qty, string $field, ?ManufacturingOrder $order = null): void
    {
        $layers   = $this->layers->lockAvailable($productId, $warehouseId);
        $onHand   = (int) $layers->sum('qty_remaining');
        $reserved = (int) ($this->reservedFrom([$productId], $warehouseId, $order)[$productId] ?? 0);

        if ($qty <= $onHand && $qty > $onHand - $reserved) {
            throw ValidationException::withMessages([$field => __('Only :free of :product are free in this warehouse. Manufacturing orders reserved :reserved.', [
                'free' => max(0, $onHand - $reserved), 'product' => $layers->first()->product?->name ?? "#$productId", 'reserved' => $reserved,
            ])]);
        }
    }

    /** What others reserved, by product id. An order that reserves only gives way to the ones made before it. */
    private function reservedFrom(array $productIds, int $warehouseId, ?ManufacturingOrder $order): Collection
    {
        return $this->orders->reserved($productIds, $warehouseId, $order?->reserve_materials ? $order->id : null)->pluck('qty', 'product_id');
    }
}
