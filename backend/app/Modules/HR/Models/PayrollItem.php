<?php

namespace App\Modules\HR\Models;

use App\Models\BaseModel;
use App\Models\Concerns\LogsActivity;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PayrollItem extends BaseModel
{
    use LogsActivity;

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

    public function activityLabel(): string
    {
        return sprintf('%s — %s', $this->payrollRun->activityLabel(), $this->employee?->name);
    }

    /** Calculated amounts follow the salary, attendance and rates; only what a user typed is logged. */
    protected function isActivityLogged(): bool
    {
        return ! $this->is_auto;
    }
}
