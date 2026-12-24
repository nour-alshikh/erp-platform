<?php

namespace App\Modules\Sales\Repositories\Interfaces;

use App\Base\ListsRecords;
use App\Modules\Sales\Models\Customer;

interface CustomerRepositoryInterface extends ListsRecords
{
    public function findOrFail(int $id): Customer;
    public function lock(int $id): Customer;
    public function create(array $data): Customer;
    public function update(Customer $customer, array $data): Customer;
    public function delete(Customer $customer): bool;
}
