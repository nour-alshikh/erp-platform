<?php

namespace App\Modules\Accounting\Models;

use App\Models\BaseModel;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Joins lines of a bank statement with the lines of our books that are the same money. */
class BankMatch extends BaseModel
{
    protected $fillable = ['company_id', 'bank_statement_id', 'is_auto'];

    protected function casts(): array
    {
        return ['is_auto' => 'boolean'];
    }

    public function statement(): BelongsTo
    {
        return $this->belongsTo(BankStatement::class, 'bank_statement_id');
    }
}
