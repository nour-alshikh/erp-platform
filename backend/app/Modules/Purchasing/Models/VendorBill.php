<?php

namespace App\Modules\Purchasing\Models;

use App\Models\BaseModel;
use App\Models\Concerns\LogsActivity;
use App\Modules\Accounting\Models\Concerns\HasOpenBalance;
use App\Modules\Accounting\Models\VoucherAllocation;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class VendorBill extends BaseModel
{
    use HasOpenBalance, LogsActivity;

    protected $fillable = [
        'company_id', 'vendor_id', 'grn_id', 'bill_number',
        'date', 'due_date', 'status', 'is_opening', 'tax', 'total', 'paid_amount', 'credited_amount',
    ];

    protected function casts(): array
    {
        return [
            'date'            => 'date',
            'due_date'        => 'date',
            'is_opening'      => 'boolean',
            'tax'             => 'integer', // included in total
            'total'           => 'integer',
            'paid_amount'     => 'integer',
            'credited_amount' => 'integer',
        ];
    }

    public function vendor(): BelongsTo
    {
        return $this->belongsTo(Vendor::class);
    }

    public function goodsReceivedNote(): BelongsTo
    {
        return $this->belongsTo(GoodsReceivedNote::class, 'grn_id');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(VoucherAllocation::class)->active();
    }

    public function getBalanceDueAttribute(): int
    {
        return $this->total - $this->paid_amount - $this->credited_amount;
    }
}
