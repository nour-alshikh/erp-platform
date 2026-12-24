<?php

namespace App\Modules\Purchasing\Repositories;


use Illuminate\Database\Eloquent\Model;
use App\Base\BaseRepository;
use App\Modules\Purchasing\Models\VendorBill;
use App\Modules\Purchasing\Repositories\Interfaces\VendorBillRepositoryInterface;
use Illuminate\Pagination\LengthAwarePaginator;

class VendorBillRepository extends BaseRepository implements VendorBillRepositoryInterface
{
    public function __construct(VendorBill $model)
    {
        parent::__construct($model);
    }

    public function paginate(int $perPage = 15): LengthAwarePaginator
    {
        return $this->model->with('vendor')->orderByDesc('date')->paginate($perPage);
    }

    public function findOrFail(int $id): VendorBill
    {
        return $this->model->with(['vendor', 'payments.voucher'])->findOrFail($id);
    }

    public function create(array $data): VendorBill
    {
        return $this->model->create($data);
    }

    public function update(Model $bill, array $data): VendorBill
    {
        $bill->update($data);
        return $bill->fresh('vendor');
    }

    /** Continues after the highest number, because opening documents keep the numbers they had before. */
    public function nextBillNumber(): string
    {
        $prefix = 'BILL-'.now()->year.'-';
        $last   = $this->model->withTrashed()
            ->whereRaw('bill_number REGEXP ?', ["^{$prefix}[0-9]{1,9}$"])
            ->selectRaw('MAX(CAST(SUBSTRING(bill_number, ?) AS UNSIGNED)) as last', [strlen($prefix) + 1])
            ->value('last');

        return $prefix.str_pad((string) ((int) $last + 1), 4, '0', STR_PAD_LEFT);
    }
}
