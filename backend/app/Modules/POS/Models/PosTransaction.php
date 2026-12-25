<?php

namespace App\Modules\POS\Models;

use App\Models\BaseModel;
use App\Models\Concerns\LogsActivity;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PosTransaction extends BaseModel
{
    use LogsActivity;

    protected $fillable = [
        'company_id', 'pos_session_id', 'transaction_number', 'date',
        'subtotal', 'discount', 'tax', 'total', 'status',
    ];

    protected function casts(): array
    {
        return [
            'date'     => 'datetime',
            'subtotal' => 'integer',
            'discount' => 'integer',
            'tax'      => 'integer',
            'total'    => 'integer',
        ];
    }

    public function session(): BelongsTo
    {
        return $this->belongsTo(PosSession::class, 'pos_session_id');
    }

    public function lines(): HasMany
    {
        return $this->hasMany(PosTransactionLine::class);
    }

    /** Without the cancelled ones. */
    public function returns(): HasMany
    {
        return $this->hasMany(PosReturn::class)->whereNull('cancelled_on');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(PosPayment::class);
    }
}
