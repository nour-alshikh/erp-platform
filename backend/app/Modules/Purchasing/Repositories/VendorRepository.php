<?php

namespace App\Modules\Purchasing\Repositories;

use Illuminate\Database\Eloquent\Model;
use App\Base\BaseRepository;
use App\Modules\Purchasing\Models\Vendor;
use App\Modules\Purchasing\Repositories\Interfaces\VendorRepositoryInterface;
use Illuminate\Database\Eloquent\Collection;

class VendorRepository extends BaseRepository implements VendorRepositoryInterface
{
    protected const SEARCH = ['name', 'email', 'phone'];

    protected const ORDER = ['name' => 'asc', 'id' => 'asc'];

    protected const SORTS = ['name', 'email', 'phone', 'payment_terms_days', 'balance'];

    public function __construct(Vendor $model)
    {
        parent::__construct($model);
    }

    public function all(): Collection
    {
        return $this->model->orderBy('name')->get();
    }

    public function findOrFail(int $id): Vendor
    {
        return $this->model->findOrFail($id);
    }

    public function create(array $data): Vendor
    {
        return $this->model->create($data);
    }

    public function update(Model $vendor, array $data): Vendor
    {
        $vendor->update($data);
        return $vendor->fresh();
    }

    public function delete(Model $vendor): bool
    {
        return $vendor->delete();
    }
}
