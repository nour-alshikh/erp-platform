<?php

namespace App\Modules\Assets\Repositories\Interfaces;

use App\Base\ListsRecords;
use App\Modules\Assets\Models\FixedAsset;
use App\Modules\Purchasing\Models\VendorBill;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;

interface FixedAssetRepositoryInterface extends ListsRecords
{
    public function findOrFail(int $id): FixedAsset;
    public function lock(int $id): FixedAsset;
    public function create(array $data): Model;
    public function update(Model $asset, array $data): Model;

    /** FA-0001: one sequence per company. Call with the company locked. */
    public function nextNumber(): string;

    /** Assets in use that lose value. */
    public function depreciating(bool $lock = false): Collection;

    /** @return array{count: int, cost: int, accumulated: int} of the assets in use */
    public function totals(): array;

    public function addDepreciation(FixedAsset $asset, int $cents): void;

    /** The bill is locked and removed when nothing was paid on it. False when something was. */
    public function removeBill(VendorBill $bill): bool;
}
