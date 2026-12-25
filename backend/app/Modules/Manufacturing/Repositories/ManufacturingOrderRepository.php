<?php

namespace App\Modules\Manufacturing\Repositories;

use App\Base\BaseRepository;
use App\Modules\Manufacturing\Models\ManufacturingOrder;
use App\Modules\Manufacturing\Repositories\Interfaces\ManufacturingOrderRepositoryInterface;

class ManufacturingOrderRepository extends BaseRepository implements ManufacturingOrderRepositoryInterface
{
    protected const WITH = ['product', 'warehouse'];

    protected const SEARCH = ['number', 'product.name', 'product.sku'];

    protected const FILTERS = ['status', 'warehouse_id', 'product_id'];

    protected const DATE = 'date';

    protected const ORDER = ['date' => 'desc', 'id' => 'desc'];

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

    public function replaceLines(ManufacturingOrder $order, array $materials): void
    {
        $order->lines()->forceDelete();
        foreach ($materials as $productId => $qty) {
            $order->lines()->create(['company_id' => $order->company_id, 'product_id' => $productId, 'qty' => $qty]);
        }
        $order->unsetRelation('lines');
    }
}
