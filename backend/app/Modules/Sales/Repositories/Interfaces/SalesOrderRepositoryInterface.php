<?php

namespace App\Modules\Sales\Repositories\Interfaces;

use App\Base\ListsRecords;
use App\Modules\Sales\Models\SalesOrder;

interface SalesOrderRepositoryInterface extends ListsRecords
{
    public function findOrFail(int $id): SalesOrder;
    public function create(array $data): SalesOrder;
    public function update(SalesOrder $order, array $data): SalesOrder;
}
