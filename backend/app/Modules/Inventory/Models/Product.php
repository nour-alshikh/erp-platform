<?php

namespace App\Modules\Inventory\Models;

use App\Models\BaseModel;
use App\Models\Concerns\LogsActivity;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Product extends BaseModel
{
    use LogsActivity;

    protected $fillable = [
        'company_id', 'name', 'sku', 'barcode',
        'unit_of_measure', 'reorder_point', 'cost_price', 'selling_price', 'tax_rate',
    ];

    protected function casts(): array
    {
        return [
            'reorder_point' => 'integer',
            'cost_price'    => 'integer',
            'selling_price' => 'integer',
            'tax_rate'      => 'float', // null: the company's rate
        ];
    }

    public function stockMovements(): HasMany
    {
        return $this->hasMany(StockMovement::class);
    }

    public function stockLayers(): HasMany
    {
        return $this->hasMany(StockLayer::class);
    }

    public function currentStock(int $warehouseId): int
    {
        // Derived from FIFO layers so transfers are handled correctly
        return (int) $this->stockLayers()
            ->where('warehouse_id', $warehouseId)
            ->sum('qty_remaining');
    }
}
