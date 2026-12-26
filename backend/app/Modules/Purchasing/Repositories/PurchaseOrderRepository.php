<?php

namespace App\Modules\Purchasing\Repositories;

use Illuminate\Database\Eloquent\Model;
use App\Base\BaseRepository;
use App\Modules\Purchasing\Models\PurchaseOrder;
use App\Modules\Purchasing\Repositories\Interfaces\PurchaseOrderRepositoryInterface;

class PurchaseOrderRepository extends BaseRepository implements PurchaseOrderRepositoryInterface
{
    protected const WITH = ['vendor'];

    protected const SEARCH = ['vendor.name', 'notes'];

    protected const NUMBER_PREFIX = 'PO';

    protected const FILTERS = ['status', 'vendor_id'];

    protected const DATE = 'date';

    protected const ORDER = ['date' => 'desc', 'id' => 'desc'];

    protected const SORTS = [
        'id', 'vendor.name', 'date', 'status',
        'total' => 'total * exchange_rate',
    ];

    public function __construct(PurchaseOrder $model)
    {
        parent::__construct($model);
    }

    public function findOrFail(int $id): PurchaseOrder
    {
        return $this->model->with(['vendor', 'lines.product'])->findOrFail($id);
    }

    public function create(array $data): PurchaseOrder
    {
        return $this->model->create($data);
    }

    public function update(Model $po, array $data): PurchaseOrder
    {
        $po->update($data);
        return $po->fresh(['vendor', 'lines.product']);
    }

    public function delete(Model $po): bool
    {
        return $po->delete();
    }
}
