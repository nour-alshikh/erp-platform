<?php

namespace App\Modules\Inventory\Repositories;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use App\Base\BaseRepository;
use App\Modules\Inventory\Models\Product;
use App\Modules\Inventory\Models\StockLayer;
use App\Modules\Inventory\Repositories\Interfaces\ProductRepositoryInterface;

class ProductRepository extends BaseRepository implements ProductRepositoryInterface
{
    protected const SEARCH = ['name', 'sku', 'barcode'];

    protected const ORDER = ['name' => 'asc', 'id' => 'asc'];

    protected const SORTS = ['name', 'sku', 'unit_of_measure', 'cost_price', 'selling_price', 'reorder_point'];

    public function __construct(Product $model)
    {
        parent::__construct($model);
    }

    /** stock=low: at or under the reorder point in a warehouse; stock=out: nothing left anywhere. */
    protected function applyFilters(Builder $query, array $filters): void
    {
        match ($filters['stock'] ?? null) {
            'low' => $query->whereIn('id', StockLayer::whereHas('warehouse')
                ->join('products as p', 'p.id', '=', 'stock_layers.product_id')
                ->groupBy('stock_layers.product_id', 'stock_layers.warehouse_id', 'p.reorder_point')
                ->havingRaw('SUM(stock_layers.qty_remaining) <= p.reorder_point')
                ->select('stock_layers.product_id')),
            'out'   => $query->whereNotIn('id', StockLayer::where('qty_remaining', '>', 0)->select('product_id')),
            default => null,
        };
    }

    public function findOrFail(int $id): Product
    {
        return $this->model->findOrFail($id);
    }

    public function create(array $data): Product
    {
        return $this->model->create($data);
    }

    public function update(Model $product, array $data): Product
    {
        $product->update($data);
        return $product->fresh();
    }

    public function delete(Model $product): bool
    {
        return $product->delete();
    }

    /** @return array<int, ?float> product id => its own VAT rate */
    public function taxRates(array $ids): array
    {
        return $this->model->withTrashed()->whereKey($ids)->get(['id', 'tax_rate'])->pluck('tax_rate', 'id')->all();
    }

    public function findBySku(string $sku): ?Product
    {
        return $this->model->where('sku', $sku)->first();
    }
}
