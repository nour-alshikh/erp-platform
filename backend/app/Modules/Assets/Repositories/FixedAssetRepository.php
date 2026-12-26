<?php

namespace App\Modules\Assets\Repositories;

use App\Base\BaseRepository;
use App\Modules\Assets\Models\FixedAsset;
use App\Modules\Assets\Repositories\Interfaces\FixedAssetRepositoryInterface;
use App\Modules\Purchasing\Models\VendorBill;
use Illuminate\Database\Eloquent\Collection;

class FixedAssetRepository extends BaseRepository implements FixedAssetRepositoryInterface
{
    private const PREFIX = 'FA-';

    protected const WITH = ['branch'];

    protected const SEARCH = ['number', 'name', 'serial_number'];

    protected const FILTERS = ['status', 'category', 'branch_id'];

    protected const DATE = 'purchase_date';

    protected const SORTS = [
        'number', 'name', 'category', 'purchase_date', 'status', 'cost',
        'book_value' => "case when status = 'active' then 1.0 * cost - accumulated_depreciation else 0 end",
    ];

    public function __construct(FixedAsset $model)
    {
        parent::__construct($model);
    }

    public function findOrFail(int $id): FixedAsset
    {
        return $this->model->with(['branch', 'vendorBill.vendor', 'depreciationLines.run'])->findOrFail($id);
    }

    public function lock(int $id): FixedAsset
    {
        return $this->model->lockForUpdate()->findOrFail($id);
    }

    public function nextNumber(): string
    {
        $last = $this->model->withTrashed()
            ->selectRaw('MAX(CAST(SUBSTRING(number, ?) AS UNSIGNED)) as last', [strlen(self::PREFIX) + 1])
            ->value('last');

        return self::PREFIX.str_pad((string) ((int) $last + 1), 4, '0', STR_PAD_LEFT);
    }

    public function depreciating(bool $lock = false): Collection
    {
        return $this->model->where('status', 'active')->whereNotNull('life_months')
            ->when($lock, fn ($q) => $q->lockForUpdate())
            ->orderBy('id')->get();
    }

    public function totals(): array
    {
        $totals = $this->model->where('status', 'active')->toBase()
            ->selectRaw('COUNT(*) as count, COALESCE(SUM(cost), 0) as cost, COALESCE(SUM(accumulated_depreciation), 0) as accumulated')
            ->first();

        return array_map('intval', (array) $totals);
    }

    public function addDepreciation(FixedAsset $asset, int $cents): void
    {
        $asset->update(['accumulated_depreciation' => $asset->accumulated_depreciation + $cents]);
    }

    public function removeBill(VendorBill $bill): bool
    {
        $bill = VendorBill::lockForUpdate()->findOrFail($bill->id);

        return ! $bill->paid_amount && ! $bill->credited_amount && $bill->delete();
    }
}
