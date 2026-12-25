<?php

namespace App\Modules\Manufacturing\Repositories\Interfaces;

use App\Modules\Manufacturing\Models\Bom;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Pagination\LengthAwarePaginator;

interface BomRepositoryInterface
{
    public function list(array $filters = []): LengthAwarePaginator;
    public function findOrFail(int $id): Bom;
    public function forProduct(int $productId): ?Bom;
    public function create(array $data): Model;
    public function update(Model $model, array $data): Model;
    public function delete(Model $model): bool;

    /** @param array{product_id: int, qty: int}[] $lines */
    public function replaceLines(Bom $bom, array $lines): void;
}
