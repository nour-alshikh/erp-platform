<?php

namespace App\Modules\Manufacturing\Repositories\Interfaces;

use App\Modules\Manufacturing\Models\ManufacturingOrder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Pagination\LengthAwarePaginator;

interface ManufacturingOrderRepositoryInterface
{
    public function list(array $filters = []): LengthAwarePaginator;
    public function findOrFail(int $id): ManufacturingOrder;
    public function lock(int $id): ManufacturingOrder;
    public function create(array $data): Model;
    public function update(Model $model, array $data): Model;

    /** MO-2026-0001. Lock the company first. */
    public function nextNumber(string $date): string;

    /** @param array<int, int> $materials product id => quantity */
    public function replaceLines(ManufacturingOrder $order, array $materials): void;
}
