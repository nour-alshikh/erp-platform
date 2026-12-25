<?php

namespace App\Modules\POS\Models;

use App\Models\BaseModel;
use App\Modules\Inventory\Models\Product;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PosTransactionLine extends BaseModel
{
    protected $fillable = [
        'company_id', 'pos_transaction_id', 'product_id', 'qty', 'unit_price', 'discount', 'cost_per_unit', 'cost_total',
        'total', 'tax_rate', 'tax',
    ];

    protected function casts(): array
    {
        return [
            'qty'          => 'integer',
            'unit_price'   => 'integer',
            'cost_per_unit' => 'integer',
            'cost_total'   => 'integer',
            'discount'     => 'integer',
            'total'        => 'integer', // after discount, before VAT
            'tax_rate'     => 'float',
            'tax'          => 'integer',
        ];
    }

    public function transaction(): BelongsTo
    {
        return $this->belongsTo(PosTransaction::class, 'pos_transaction_id');
    }

    /** Without those of cancelled returns. */
    public function returnLines(): HasMany
    {
        return $this->hasMany(PosReturnLine::class)->whereHas('posReturn', fn ($q) => $q->whereNull('cancelled_on'));
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }
}
