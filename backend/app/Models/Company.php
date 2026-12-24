<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class Company extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'name', 'currency', 'tax_rate', 'address', 'tax_number', 'logo_path',
        'fiscal_year_start_month', 'opening_date', 'opening_entry_id', 'is_active',
    ];

    protected function casts(): array
    {
        return [
            'fiscal_year_start_month' => 'integer',
            'opening_date'            => 'date',
        ];
    }

    /** First day of the financial year that contains the date (both Y-m-d). */
    public function fiscalYearStart(string $date): string
    {
        [$year, $month] = array_map('intval', explode('-', $date));
        $start = $this->fiscal_year_start_month ?: 1;

        return sprintf('%04d-%02d-01', $month >= $start ? $year : $year - 1, $start);
    }
}
