<?php

namespace App\Modules\Manufacturing\Repositories\Interfaces;

use App\Modules\Manufacturing\Models\ManufacturingOrder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Collection;

interface ManufacturingOrderRepositoryInterface
{
    public function list(array $filters = []): LengthAwarePaginator;
    public function findOrFail(int $id): ManufacturingOrder;
    public function lock(int $id): ManufacturingOrder;
    public function create(array $data): Model;
    public function update(Model $model, array $data): Model;

    /** MO-2026-0001. Lock the company first. */
    public function nextNumber(string $date): string;

    /** What planned orders reserve, as rows of product_id, warehouse_id and qty. Null means all; $beforeId: only orders made before that one. */
    public function reserved(?array $productIds = null, ?int $warehouseId = null, ?int $beforeId = null): Collection;

    /** @param array<int, int> $materials product id => quantity */
    public function replaceLines(ManufacturingOrder $order, array $materials): void;
}
