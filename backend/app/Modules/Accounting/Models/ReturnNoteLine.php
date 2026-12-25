<?php

namespace App\Modules\Accounting\Models;

use App\Models\BaseModel;
use App\Modules\Inventory\Models\Product;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ReturnNoteLine extends BaseModel
{
    protected $fillable = [
        'company_id', 'return_note_id', 'invoice_line_id', 'grn_line_id', 'product_id', 'qty', 'total', 'tax', 'cost_total',
    ];

    protected function casts(): array
    {
        return ['qty' => 'integer', 'total' => 'integer', 'tax' => 'integer', 'cost_total' => 'integer'];
    }

    public function returnNote(): BelongsTo
    {
        return $this->belongsTo(ReturnNote::class);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class)->withTrashed();
    }
}
