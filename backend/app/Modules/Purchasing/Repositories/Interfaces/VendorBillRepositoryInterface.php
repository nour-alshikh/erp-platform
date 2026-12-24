<?php

namespace App\Modules\Purchasing\Repositories\Interfaces;

use App\Base\ListsRecords;
use App\Modules\Purchasing\Models\VendorBill;

interface VendorBillRepositoryInterface extends ListsRecords
{
    public function findOrFail(int $id): VendorBill;
    public function create(array $data): VendorBill;
    public function update(VendorBill $bill, array $data): VendorBill;
    public function nextBillNumber(): string;
}
