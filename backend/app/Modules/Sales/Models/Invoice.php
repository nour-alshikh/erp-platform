<?php

namespace App\Modules\Sales\Models;

use App\Models\BaseModel;
use App\Models\Concerns\LogsActivity;
use App\Modules\Accounting\Models\Concerns\HasOpenBalance;
use App\Modules\Accounting\Models\ReturnNote;
use App\Modules\Accounting\Models\VoucherAllocation;
use App\Modules\Inventory\Models\Warehouse;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Invoice extends BaseModel
{
    use HasOpenBalance, LogsActivity;

    protected $fillable = [
        'company_id', 'sales_order_id', 'customer_id', 'warehouse_id', 'invoice_number',
        'date', 'due_date', 'status', 'cancelled_on', 'is_opening', 'subtotal', 'tax', 'total', 'paid_amount', 'credited_amount',
    ];

    protected function casts(): array
    {
        return [
            'date'            => 'date',
            'due_date'        => 'date',
            'cancelled_on'    => 'date',
            'is_opening'      => 'boolean',
            'subtotal'        => 'integer',
            'tax'             => 'integer',
            'total'           => 'integer',
            'paid_amount'     => 'integer',
            'credited_amount' => 'integer',
        ];
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function salesOrder(): BelongsTo
    {
        return $this->belongsTo(SalesOrder::class);
    }

    /** Where the goods left from. */
    public function warehouse(): BelongsTo
    {
        return $this->belongsTo(Warehouse::class);
    }

    public function lines(): HasMany
    {
        return $this->hasMany(InvoiceLine::class);
    }

    public function payments(): HasMany
    {
        return $this->hasMany(VoucherAllocation::class)->active();
    }

    /** Without the cancelled ones. */
    public function returnNotes(): HasMany
    {
        return $this->hasMany(ReturnNote::class)->whereNull('cancelled_on');
    }

    public function getBalanceDueAttribute(): int
    {
        return $this->status === 'cancelled' ? 0 : $this->total - $this->paid_amount - $this->credited_amount;
    }
}
