<?php

namespace App\Modules\Accounting\Models;

use App\Models\BaseModel;
use App\Modules\Purchasing\Models\VendorBill;
use App\Modules\Sales\Models\Invoice;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ReturnNoteAllocation extends BaseModel
{
    protected $fillable = ['company_id', 'return_note_id', 'invoice_id', 'vendor_bill_id', 'amount', 'base_amount', 'exchange_difference', 'journal_entry_id'];

    protected function casts(): array
    {
        return ['amount' => 'integer', 'base_amount' => 'integer', 'exchange_difference' => 'integer'];
    }

    public function invoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class);
    }

    public function vendorBill(): BelongsTo
    {
        return $this->belongsTo(VendorBill::class);
    }
}
