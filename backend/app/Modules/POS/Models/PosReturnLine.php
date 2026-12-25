<?php

namespace App\Modules\POS\Models;

use App\Models\BaseModel;
use App\Modules\Inventory\Models\Product;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PosReturnLine extends BaseModel
{
    protected $fillable = ['company_id', 'pos_return_id', 'pos_transaction_line_id', 'product_id', 'qty', 'total', 'tax', 'cost_total'];

    protected function casts(): array
    {
        return ['qty' => 'integer', 'total' => 'integer', 'tax' => 'integer', 'cost_total' => 'integer'];
    }

    public function posReturn(): BelongsTo
    {
        return $this->belongsTo(PosReturn::class);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class)->withTrashed();
    }
}
