<?php

namespace App\Modules\Accounting\Models;

use App\Models\BaseModel;
use App\Models\Concerns\LogsActivity;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** The bank details of a cash account in the chart of accounts. */
class BankAccount extends BaseModel
{
    use LogsActivity;

    protected $fillable = ['company_id', 'account_id', 'bank_name', 'account_number', 'iban'];

    public function account(): BelongsTo
    {
        return $this->belongsTo(Account::class);
    }

    public function statements(): HasMany
    {
        return $this->hasMany(BankStatement::class);
    }

    public function activityLabel(): string
    {
        return $this->account->activityLabel();
    }
}
