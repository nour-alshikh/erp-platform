<?php

namespace App\Modules\Purchasing\Repositories;

use Illuminate\Database\Eloquent\Model;
use App\Base\BaseRepository;
use App\Modules\Purchasing\Models\GoodsReceivedNote;
use App\Modules\Purchasing\Repositories\Interfaces\GrnRepositoryInterface;

class GrnRepository extends BaseRepository implements GrnRepositoryInterface
{
    protected const WITH = ['purchaseOrder.vendor', 'warehouse'];

    protected const SEARCH = ['purchaseOrder.vendor.name', 'notes'];

    protected const NUMBER_PREFIX = 'GRN';

    protected const FILTERS = ['status', 'warehouse_id', 'purchase_order_id'];

    protected const DATE = 'date';

    protected const ORDER = ['date' => 'desc', 'id' => 'desc'];

    protected const SORTS = ['id', 'purchase_order_id', 'purchaseOrder.vendor.name', 'warehouse.name', 'date', 'status'];

    public function __construct(GoodsReceivedNote $model)
    {
        parent::__construct($model);
    }

    public function findOrFail(int $id): GoodsReceivedNote
    {
        return $this->model
            ->with(['purchaseOrder.vendor', 'warehouse', 'lines.product', 'lines.returnLines', 'vendorBill'])
            ->findOrFail($id);
    }

    public function create(array $data): GoodsReceivedNote
    {
        return $this->model->create($data);
    }

    public function update(Model $grn, array $data): GoodsReceivedNote
    {
        $grn->update($data);
        return $grn->fresh(['purchaseOrder.vendor', 'warehouse', 'lines.product', 'vendorBill']);
    }

    public function delete(Model $grn): bool
    {
        return $grn->delete();
    }
}
