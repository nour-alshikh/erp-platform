<?php

namespace App\Modules\Purchasing\Models;

use App\Models\BaseModel;
use App\Modules\Accounting\Models\ReturnNoteLine;
use App\Modules\Inventory\Models\Product;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class GrnLine extends BaseModel
{
    protected $fillable = [
        'company_id', 'grn_id', 'product_id', 'qty_ordered', 'qty_received', 'unit_cost', 'tax_rate', 'tax',
    ];

    protected function casts(): array
    {
        return [
            'qty_ordered'  => 'integer',
            'qty_received' => 'integer',
            'unit_cost'    => 'integer',
            'tax_rate'     => 'float',
            'tax'          => 'integer',
        ];
    }

    public function goodsReceivedNote(): BelongsTo
    {
        return $this->belongsTo(GoodsReceivedNote::class, 'grn_id');
    }

    /** Without those of cancelled returns. */
    public function returnLines(): HasMany
    {
        return $this->hasMany(ReturnNoteLine::class)->whereHas('returnNote', fn ($q) => $q->whereNull('cancelled_on'));
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }
}
