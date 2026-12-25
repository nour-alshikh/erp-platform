<?php

namespace App\Modules\Purchasing\Models;

use App\Models\BaseModel;
use App\Models\Concerns\LogsActivity;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class PurchaseOrder extends BaseModel
{
    use LogsActivity;

    protected $fillable = ['company_id', 'vendor_id', 'date', 'status', 'currency', 'tax', 'total', 'notes'];

    protected function casts(): array
    {
        return [
            'date'  => 'date',
            'tax'   => 'integer',
            'total' => 'integer',
        ];
    }

    public function vendor(): BelongsTo
    {
        return $this->belongsTo(Vendor::class);
    }

    public function lines(): HasMany
    {
        return $this->hasMany(PurchaseOrderLine::class);
    }

    public function goodsReceivedNotes(): HasMany
    {
        return $this->hasMany(GoodsReceivedNote::class);
    }

    public function activityLabel(): string
    {
        return 'PO-'.$this->id;
    }
}
