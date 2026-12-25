<?php

namespace App\Modules\POS\Models;

use App\Models\BaseModel;
use App\Models\Concerns\LogsActivity;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Goods brought back with a receipt. It belongs to the session that paid the money back, not the one that sold. */
class PosReturn extends BaseModel
{
    use LogsActivity;

    protected $fillable = [
        'company_id', 'pos_session_id', 'pos_transaction_id', 'return_number', 'date', 'cancelled_on', 'method', 'tax', 'total', 'notes', 'journal_entry_id',
    ];

    protected function casts(): array
    {
        return ['date' => 'datetime', 'cancelled_on' => 'date', 'tax' => 'integer', 'total' => 'integer'];
    }

    public function transaction(): BelongsTo
    {
        return $this->belongsTo(PosTransaction::class, 'pos_transaction_id');
    }

    public function lines(): HasMany
    {
        return $this->hasMany(PosReturnLine::class);
    }
}
