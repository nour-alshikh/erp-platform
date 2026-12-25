<?php

namespace App\Modules\Sales\Models;

use App\Models\BaseModel;
use App\Models\Concerns\LogsActivity;
use App\Modules\CRM\Models\Opportunity;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Quotation extends BaseModel
{
    use LogsActivity;

    protected $fillable = [
        'company_id', 'customer_id', 'opportunity_id', 'date', 'valid_until',
        'status', 'currency', 'subtotal', 'tax', 'total', 'notes',
    ];

    protected function casts(): array
    {
        return [
            'date'        => 'date',
            'valid_until' => 'date',
            'subtotal'    => 'integer',
            'tax'         => 'integer',
            'total'       => 'integer',
        ];
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    /** The CRM opportunity it was written for, if any. */
    public function opportunity(): BelongsTo
    {
        return $this->belongsTo(Opportunity::class);
    }

    public function lines(): HasMany
    {
        return $this->hasMany(QuotationLine::class);
    }

    public function salesOrder(): HasOne
    {
        return $this->hasOne(SalesOrder::class);
    }

    public function activityLabel(): string
    {
        return 'QT-'.$this->id;
    }
}
