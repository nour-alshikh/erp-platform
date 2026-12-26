<?php

namespace App\Modules\Sales\Repositories;

use Illuminate\Database\Eloquent\Model;
use App\Base\BaseRepository;
use App\Modules\Sales\Models\SalesOrder;
use App\Modules\Sales\Repositories\Interfaces\SalesOrderRepositoryInterface;

class SalesOrderRepository extends BaseRepository implements SalesOrderRepositoryInterface
{
    protected const WITH = ['customer'];

    protected const SEARCH = ['customer.name'];

    protected const NUMBER_PREFIX = 'SO';

    protected const FILTERS = ['status', 'customer_id'];

    protected const DATE = 'date';

    protected const ORDER = ['date' => 'desc', 'id' => 'desc'];

    protected const SORTS = [
        'id', 'customer.name', 'date', 'status',
        'total' => 'total * exchange_rate',
    ];

    public function __construct(SalesOrder $model)
    {
        parent::__construct($model);
    }

    public function findOrFail(int $id): SalesOrder
    {
        return $this->model->with(['customer', 'lines.product', 'invoice'])->findOrFail($id);
    }

    public function create(array $data): SalesOrder
    {
        return $this->model->create($data);
    }

    public function update(Model $order, array $data): SalesOrder
    {
        $order->update($data);
        return $order->fresh(['customer', 'lines.product']);
    }
}
