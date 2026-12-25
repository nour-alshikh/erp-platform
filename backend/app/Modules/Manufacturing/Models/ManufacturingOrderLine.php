<?php

namespace App\Modules\Manufacturing\Models;

use App\Models\BaseModel;
use App\Modules\Inventory\Models\Product;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A material: how much the recipe needs, and how much was really used. */
class ManufacturingOrderLine extends BaseModel
{
    protected $fillable = ['company_id', 'manufacturing_order_id', 'product_id', 'qty', 'used_qty', 'cost'];

    protected function casts(): array
    {
        return ['qty' => 'integer', 'used_qty' => 'integer', 'cost' => 'integer'];
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class)->withTrashed();
    }
}
