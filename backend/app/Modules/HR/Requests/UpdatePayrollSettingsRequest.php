<?php

namespace App\Modules\HR\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdatePayrollSettingsRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'social_insurance_rate'  => ['required', 'numeric', 'decimal:0,2', 'between:0,100'],
            'payroll_tax_rate'       => ['required', 'numeric', 'decimal:0,2', 'between:0,100'],
            'deduct_absences'        => ['required', 'boolean'],
            'working_days_per_month' => ['required', 'integer', 'between:1,31'],
        ];
    }
}
