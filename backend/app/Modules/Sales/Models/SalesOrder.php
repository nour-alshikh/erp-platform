<?php

namespace App\Modules\Sales\Models;

use App\Models\BaseModel;
use App\Models\Concerns\LogsActivity;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class SalesOrder extends BaseModel
{
    use LogsActivity;

    protected $fillable = [
        'company_id', 'quotation_id', 'customer_id', 'date', 'status', 'currency', 'subtotal', 'tax', 'total',
    ];

    protected function casts(): array
    {
        return [
            'date'     => 'date',
            'subtotal' => 'integer',
            'tax'      => 'integer',
            'total'    => 'integer',
        ];
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function quotation(): BelongsTo
    {
        return $this->belongsTo(Quotation::class);
    }

    public function lines(): HasMany
    {
        return $this->hasMany(SalesOrderLine::class);
    }

    /** A cancelled invoice frees its order to be invoiced again. */
    public function invoice(): HasOne
    {
        return $this->hasOne(Invoice::class)->where('status', '!=', 'cancelled');
    }

    public function activityLabel(): string
    {
        return 'SO-'.$this->id;
    }
}
