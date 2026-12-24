<?php

namespace App\Modules\HR\Models;

use App\Models\BaseModel;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PayrollItem extends BaseModel
{
    /** What a user can add to a payroll => its type and usual description. The rest is calculated. */
    public const MANUAL = [
        'bonus'    => ['type' => 'earning',   'description' => 'Bonus'],
        'overtime' => ['type' => 'earning',   'description' => 'Overtime'],
        'penalty'  => ['type' => 'deduction', 'description' => 'Penalty'],
        'advance'  => ['type' => 'deduction', 'description' => 'Advance repayment'],
    ];

    protected $fillable = [
        'company_id', 'payroll_run_id', 'employee_id', 'type', 'category', 'is_auto', 'description', 'amount',
    ];

    protected function casts(): array
    {
        return ['amount' => 'integer', 'is_auto' => 'boolean'];
    }

    public function payrollRun(): BelongsTo
    {
        return $this->belongsTo(PayrollRun::class);
    }

    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }
}
