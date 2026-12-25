<?php

namespace App\Modules\Manufacturing\Models;

use App\Models\BaseModel;
use App\Modules\Inventory\Models\Product;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BomLine extends BaseModel
{
    protected $fillable = ['company_id', 'bom_id', 'product_id', 'qty'];

    protected function casts(): array
    {
        return ['qty' => 'integer'];
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class)->withTrashed();
    }
}
