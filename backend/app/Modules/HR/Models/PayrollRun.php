<?php

namespace App\Modules\HR\Models;

use App\Models\BaseModel;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PayrollRun extends BaseModel
{
    protected $fillable = ['company_id', 'month', 'year', 'status', 'paid_from'];

    public function payrollItems(): HasMany
    {
        // Salary first, then what was added to it, then the deductions.
        return $this->hasMany(PayrollItem::class)->orderBy('type')->orderByDesc('is_auto')->orderBy('id');
    }
}
