<?php

namespace App\Modules\Sales\Repositories\Interfaces;

use App\Base\ListsRecords;
use App\Modules\Sales\Models\Invoice;

interface InvoiceRepositoryInterface extends ListsRecords
{
    public function findOrFail(int $id): Invoice;
    public function lock(int $id): Invoice;
    public function create(array $data): Invoice;
    public function update(Invoice $invoice, array $data): Invoice;
    public function nextInvoiceNumber(): string;
}
