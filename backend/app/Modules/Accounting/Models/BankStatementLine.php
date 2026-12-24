<?php

namespace App\Modules\Accounting\Models;

use App\Models\BaseModel;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BankStatementLine extends BaseModel
{
    protected $fillable = [
        'company_id', 'bank_statement_id', 'bank_match_id', 'date', 'description', 'reference', 'amount', 'is_opening',
    ];

    protected function casts(): array
    {
        return ['date' => 'date', 'amount' => 'integer', 'is_opening' => 'boolean'];
    }

    public function statement(): BelongsTo
    {
        return $this->belongsTo(BankStatement::class, 'bank_statement_id');
    }
}
