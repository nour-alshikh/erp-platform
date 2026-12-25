<?php

namespace App\Modules\Accounting\Models;

use App\Models\BaseModel;
use App\Modules\Purchasing\Models\VendorBill;
use App\Modules\Sales\Models\Invoice;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class VoucherAllocation extends BaseModel
{
    protected $fillable = [
        'company_id', 'voucher_id', 'invoice_id', 'vendor_bill_id', 'amount', 'base_amount', 'exchange_difference', 'journal_entry_id',
    ];

    protected function casts(): array
    {
        return ['amount' => 'integer', 'base_amount' => 'integer', 'exchange_difference' => 'integer'];
    }

    public function voucher(): BelongsTo
    {
        return $this->belongsTo(Voucher::class);
    }

    public function invoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class);
    }

    public function vendorBill(): BelongsTo
    {
        return $this->belongsTo(VendorBill::class);
    }

    /** Leaves out allocations of cancelled vouchers. */
    public function scopeActive(Builder $query): void
    {
        $query->whereHas('voucher', fn ($q) => $q->where('status', 'posted'));
    }
}
