<?php

namespace App\Models;

use App\Models\Concerns\LogsActivity;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Company extends Model
{
    use LogsActivity, SoftDeletes;

    protected $fillable = [
        'name', 'currency', 'tax_rate', 'social_insurance_rate', 'payroll_tax_rate', 'deduct_absences', 'working_days_per_month', 'address', 'tax_number', 'logo_path',
        'fiscal_year_start_month', 'opening_date', 'opening_entry_id', 'is_active',
    ];

    protected function casts(): array
    {
        return [
            'tax_rate'                => 'float',
            'social_insurance_rate'   => 'float',
            'payroll_tax_rate'        => 'float',
            'deduct_absences'         => 'boolean',
            'working_days_per_month'  => 'integer',
            'fiscal_year_start_month' => 'integer',
            'opening_date'            => 'date',
            'is_active'               => 'boolean',
        ];
    }

    public function users(): BelongsToMany
    {
        return $this->belongsToMany(User::class);
    }

    /** First day of the financial year that contains the date (both Y-m-d). */
    public function fiscalYearStart(string $date): string
    {
        [$year, $month] = array_map('intval', explode('-', $date));
        $start = $this->fiscal_year_start_month ?: 1;

        return sprintf('%04d-%02d-01', $month >= $start ? $year : $year - 1, $start);
    }

    protected function activityCompanyId(): int
    {
        return $this->id;
    }

    protected function unloggedAttributes(): array
    {
        return ['logo_path', 'opening_entry_id'];
    }
}
