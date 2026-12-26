<?php

namespace App\Modules\Manufacturing\Repositories;

use App\Base\BaseRepository;
use App\Modules\Manufacturing\Models\ManufacturingOrder;
use App\Modules\Manufacturing\Repositories\Interfaces\ManufacturingOrderRepositoryInterface;
use Illuminate\Support\Collection;

class ManufacturingOrderRepository extends BaseRepository implements ManufacturingOrderRepositoryInterface
{
    protected const WITH = ['product', 'warehouse'];

    protected const SEARCH = ['number', 'product.name', 'product.sku'];

    protected const FILTERS = ['status', 'warehouse_id', 'product_id'];

    protected const DATE = 'date';

    protected const ORDER = ['date' => 'desc', 'id' => 'desc'];

    protected const SORTS = [
        'number', 'product.name', 'warehouse.name', 'status',
        'date' => 'coalesce(done_on, date)',
        'qty' => 'coalesce(produced_qty, qty)',
        'total_cost' => 'material_cost + labour_cost',
    ];

    public function __construct(ManufacturingOrder $model)
    {
        parent::__construct($model);
    }

    public function findOrFail(int $id): ManufacturingOrder
    {
        return $this->model->with([...self::WITH, 'lines.product'])->findOrFail($id);
    }

    public function lock(int $id): ManufacturingOrder
    {
        return $this->model->with(['lines.product', 'product'])->lockForUpdate()->findOrFail($id);
    }

    public function nextNumber(string $date): string
    {
        $prefix = 'MO-'.substr($date, 0, 4).'-';
        $last   = $this->model->withTrashed()->where('number', 'like', $prefix.'%')
            ->selectRaw('MAX(CAST(SUBSTRING(number, ?) AS UNSIGNED)) as last', [strlen($prefix) + 1])
            ->value('last');

        return $prefix.str_pad((string) ((int) $last + 1), 4, '0', STR_PAD_LEFT);
    }

    public function reserved(?array $productIds = null, ?int $warehouseId = null, ?int $beforeId = null): Collection
    {
        return $this->model->newQuery()
            ->join('manufacturing_order_lines as lines', 'lines.manufacturing_order_id', '=', 'manufacturing_orders.id')
            ->whereNull('lines.deleted_at')
            ->where('manufacturing_orders.status', 'planned')
            ->where('manufacturing_orders.reserve_materials', true)
            ->when($productIds !== null, fn ($q) => $q->whereIn('lines.product_id', $productIds))
            ->when($warehouseId, fn ($q) => $q->where('manufacturing_orders.warehouse_id', $warehouseId))
            ->when($beforeId, fn ($q) => $q->where('manufacturing_orders.id', '<', $beforeId))
            ->groupBy('lines.product_id', 'manufacturing_orders.warehouse_id')
            ->selectRaw('lines.product_id, manufacturing_orders.warehouse_id, SUM(lines.qty) as qty')
            ->toBase()->get();
    }

    public function replaceLines(ManufacturingOrder $order, array $materials): void
    {
        $order->lines()->forceDelete();
        foreach ($materials as $productId => $qty) {
            $order->lines()->create(['company_id' => $order->company_id, 'product_id' => $productId, 'qty' => $qty]);
        }
        $order->unsetRelation('lines');
    }
}
