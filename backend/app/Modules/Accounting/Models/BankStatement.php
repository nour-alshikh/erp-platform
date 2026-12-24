<?php

namespace App\Modules\Accounting\Models;

use App\Models\BaseModel;
use App\Models\Concerns\LogsActivity;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class BankStatement extends BaseModel
{
    use LogsActivity;

    protected $fillable = [
        'company_id', 'bank_account_id', 'from_date', 'to_date', 'opening_balance', 'closing_balance', 'status', 'file_name',
    ];

    protected function casts(): array
    {
        return ['from_date' => 'date', 'to_date' => 'date', 'opening_balance' => 'integer', 'closing_balance' => 'integer'];
    }

    public function bankAccount(): BelongsTo
    {
        return $this->belongsTo(BankAccount::class);
    }

    public function lines(): HasMany
    {
        return $this->hasMany(BankStatementLine::class);
    }

    public function matches(): HasMany
    {
        return $this->hasMany(BankMatch::class);
    }

    public function activityLabel(): string
    {
        return "{$this->bankAccount->activityLabel()} {$this->to_date->toDateString()}";
    }
}
