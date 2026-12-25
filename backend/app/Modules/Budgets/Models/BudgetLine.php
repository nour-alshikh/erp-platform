<?php

namespace App\Modules\Budgets\Models;

use App\Models\BaseModel;
use App\Modules\Accounting\Models\Account;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** What is planned for one account in one month. */
class BudgetLine extends BaseModel
{
    protected $fillable = ['company_id', 'budget_id', 'account_id', 'month', 'amount'];

    protected function casts(): array
    {
        return ['month' => 'date', 'amount' => 'integer'];
    }

    public function account(): BelongsTo
    {
        return $this->belongsTo(Account::class);
    }
}
