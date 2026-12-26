<?php

namespace App\Modules\Sales\Repositories;

use Illuminate\Database\Eloquent\Model;
use App\Base\BaseRepository;
use App\Modules\Sales\Models\Customer;
use App\Modules\Sales\Repositories\Interfaces\CustomerRepositoryInterface;

class CustomerRepository extends BaseRepository implements CustomerRepositoryInterface
{
    protected const SEARCH = ['name', 'email', 'phone'];

    protected const ORDER = ['name' => 'asc', 'id' => 'asc'];

    protected const SORTS = ['name', 'email', 'phone', 'credit_limit', 'payment_terms_days', 'balance'];

    public function __construct(Customer $model)
    {
        parent::__construct($model);
    }

    public function findOrFail(int $id): Customer
    {
        return $this->model->findOrFail($id);
    }

    public function lock(int $id): Customer
    {
        return $this->model->withTrashed()->lockForUpdate()->findOrFail($id);
    }

    public function create(array $data): Customer
    {
        return $this->model->create($data);
    }

    public function update(Model $customer, array $data): Customer
    {
        $customer->update($data);
        return $customer->fresh();
    }

    public function delete(Model $customer): bool
    {
        return (bool) $customer->delete();
    }
}
