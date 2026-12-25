<?php

namespace App\Modules\Sales\Models;

use App\Models\BaseModel;
use App\Modules\Accounting\Models\ReturnNoteLine;
use App\Modules\Inventory\Models\Product;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class InvoiceLine extends BaseModel
{
    protected $fillable = [
        'company_id', 'invoice_id', 'product_id', 'qty', 'unit_price', 'total', 'cost_total', 'tax_rate', 'tax',
    ];

    protected function casts(): array
    {
        return [
            'qty'        => 'integer',
            'unit_price' => 'integer',
            'total'      => 'integer',
            'tax_rate'   => 'float',
            'tax'        => 'integer',
            'cost_total' => 'integer',
        ];
    }

    public function invoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class);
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
