<?php

namespace App\Modules\Purchasing\Repositories;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use App\Base\BaseRepository;
use App\Modules\Purchasing\Models\VendorBill;
use App\Modules\Purchasing\Repositories\Interfaces\VendorBillRepositoryInterface;

class VendorBillRepository extends BaseRepository implements VendorBillRepositoryInterface
{
    protected const WITH = ['vendor'];

    protected const SEARCH = ['bill_number', 'vendor.name'];

    protected const FILTERS = ['status', 'vendor_id'];

    protected const DATE = 'date';

    protected const ORDER = ['date' => 'desc', 'id' => 'desc'];

    protected const SORTS = [
        'bill_number', 'vendor.name', 'date', 'due_date', 'status',
        'total' => 'base_total',
        'balance_due' => '1.0 * base_total - base_settled',
    ];

    public function __construct(VendorBill $model)
    {
        parent::__construct($model);
    }

    /** Bills not fully paid. overdue=1: the due date has passed; due_within=7: it is at most 7 days away, or passed. */
    protected function applyFilters(Builder $query, array $filters): void
    {
        if (! empty($filters['overdue'])) {
            $query->whereIn('status', ['unpaid', 'partial'])->where('due_date', '<', now()->toDateString());
        }
        if (isset($filters['due_within'])) {
            $query->whereIn('status', ['unpaid', 'partial'])
                ->where('due_date', '<=', now()->addDays((int) $filters['due_within'])->toDateString());
        }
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
