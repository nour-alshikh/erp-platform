<?php

namespace App\Modules\Purchasing\Repositories\Interfaces;

use App\Base\ListsRecords;
use App\Modules\Purchasing\Models\GoodsReceivedNote;

interface GrnRepositoryInterface extends ListsRecords
{
    public function findOrFail(int $id): GoodsReceivedNote;
    public function create(array $data): GoodsReceivedNote;
    public function update(GoodsReceivedNote $grn, array $data): GoodsReceivedNote;
    public function delete(GoodsReceivedNote $grn): bool;
}
