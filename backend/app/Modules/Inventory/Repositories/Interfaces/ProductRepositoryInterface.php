<?php

namespace App\Modules\Inventory\Repositories\Interfaces;

use App\Base\ListsRecords;
use App\Modules\Inventory\Models\Product;

interface ProductRepositoryInterface extends ListsRecords
{
    public function findOrFail(int $id): Product;
    public function create(array $data): Product;
    public function update(Product $product, array $data): Product;
    public function delete(Product $product): bool;
    public function taxRates(array $ids): array;
    public function findBySku(string $sku): ?Product;
}
