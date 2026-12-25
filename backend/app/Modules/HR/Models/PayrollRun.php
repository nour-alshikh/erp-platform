<?php

namespace App\Modules\HR\Models;

use App\Models\BaseModel;
use App\Models\Concerns\LogsActivity;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PayrollRun extends BaseModel
{
    use LogsActivity;

    protected $fillable = ['company_id', 'month', 'year', 'status', 'paid_from', 'journal_entry_id'];

    public function payrollItems(): HasMany
    {
        // Salary first, then what was added to it, then the deductions.
        return $this->hasMany(PayrollItem::class)->orderBy('type')->orderByDesc('is_auto')->orderBy('id');
    }

    public function activityLabel(): string
    {
        return sprintf('%02d/%04d', $this->month, $this->year);
    }
}
