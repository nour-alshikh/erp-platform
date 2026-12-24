<?php

namespace App\Modules\Purchasing\Repositories\Interfaces;

use App\Base\ListsRecords;
use App\Modules\Purchasing\Models\PurchaseOrder;

interface PurchaseOrderRepositoryInterface extends ListsRecords
{
    public function findOrFail(int $id): PurchaseOrder;
    public function create(array $data): PurchaseOrder;
    public function update(PurchaseOrder $po, array $data): PurchaseOrder;
    public function delete(PurchaseOrder $po): bool;
}
