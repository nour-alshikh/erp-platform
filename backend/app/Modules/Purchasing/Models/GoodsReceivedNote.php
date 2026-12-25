<?php

namespace App\Modules\Purchasing\Models;

use App\Models\BaseModel;
use App\Models\Concerns\LogsActivity;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class GoodsReceivedNote extends BaseModel
{
    use LogsActivity;

    protected $table = 'goods_received_notes';

    protected $fillable = ['company_id', 'purchase_order_id', 'warehouse_id', 'date', 'due_date', 'status', 'exchange_rate', 'notes'];

    protected function casts(): array
    {
        return ['date' => 'date', 'due_date' => 'date', 'exchange_rate' => 'decimal:6'];
    }

    public function purchaseOrder(): BelongsTo
    {
        return $this->belongsTo(PurchaseOrder::class);
    }

    public function warehouse(): BelongsTo
    {
        return $this->belongsTo(\App\Modules\Inventory\Models\Warehouse::class);
    }

    public function lines(): HasMany
    {
        return $this->hasMany(GrnLine::class, 'grn_id');
    }

    public function vendorBill(): HasOne
    {
        return $this->hasOne(VendorBill::class, 'grn_id');
    }

    public function activityLabel(): string
    {
        return 'GRN-'.$this->id;
    }
}
