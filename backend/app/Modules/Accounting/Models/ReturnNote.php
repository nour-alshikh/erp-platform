<?php

namespace App\Modules\Accounting\Models;

use App\Models\BaseModel;
use App\Models\Concerns\LogsActivity;
use App\Models\Company;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Purchasing\Models\VendorBill;
use App\Modules\Sales\Models\Invoice;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\MorphTo;

/** Credit note (a customer returned goods) or debit note (goods sent back to a vendor). */
class ReturnNote extends BaseModel
{
    use LogsActivity;

    protected $fillable = [
        'company_id', 'type', 'number', 'date', 'cancelled_on', 'party_type', 'party_id', 'invoice_id', 'vendor_bill_id',
        'warehouse_id', 'tax', 'total', 'applied_amount', 'currency', 'exchange_rate', 'base_total', 'base_applied', 'notes', 'journal_entry_id',
    ];

    protected function casts(): array
    {
        return [
            'date' => 'date', 'cancelled_on' => 'date', 'tax' => 'integer', 'total' => 'integer', 'applied_amount' => 'integer',
            'exchange_rate' => 'decimal:6', 'base_total' => 'integer', 'base_applied' => 'integer',
        ];
    }

    public function party(): MorphTo
    {
        return $this->morphTo()->withTrashed();
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function invoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class);
    }

    public function vendorBill(): BelongsTo
    {
        return $this->belongsTo(VendorBill::class);
    }

    public function warehouse(): BelongsTo
    {
        return $this->belongsTo(Warehouse::class)->withTrashed();
    }

    public function lines(): HasMany
    {
        return $this->hasMany(ReturnNoteLine::class);
    }

    public function allocations(): HasMany
    {
        return $this->hasMany(ReturnNoteAllocation::class);
    }

    /** Vouchers that paid the credit back, without the cancelled ones. */
    public function refunds(): HasMany
    {
        return $this->hasMany(Voucher::class)->where('status', 'posted');
    }

    /** Credit not used on another document or paid back yet. */
    public function getRemainingAttribute(): int
    {
        return $this->cancelled_on ? 0 : $this->total - $this->applied_amount
            - (int) $this->allocations->sum('amount')
            - (int) $this->refunds->sum('amount');
    }

    /** The same credit in the books. */
    public function getRemainingBaseAttribute(): int
    {
        return $this->cancelled_on ? 0 : $this->base_total - $this->base_applied
            - (int) $this->allocations->sum(fn ($a) => $a->base_amount + $a->exchange_difference)
            - (int) $this->refunds->sum('party_amount');
    }
}
