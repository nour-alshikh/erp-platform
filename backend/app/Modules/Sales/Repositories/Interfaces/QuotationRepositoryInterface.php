<?php

namespace App\Modules\Sales\Repositories\Interfaces;

use App\Base\ListsRecords;
use App\Modules\Sales\Models\Quotation;

interface QuotationRepositoryInterface extends ListsRecords
{
    public function findOrFail(int $id): Quotation;
    public function create(array $data): Quotation;
    public function update(Quotation $quotation, array $data): Quotation;
}
