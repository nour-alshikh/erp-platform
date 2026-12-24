<?php

namespace App\Modules\HR\Requests;

use App\Rules\InCompany;
use Illuminate\Foundation\Http\FormRequest;

class UpdateEmployeeRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'name'          => ['sometimes', 'string', 'max:255'],
            'national_id'   => ['nullable', 'string', 'max:50'],
            'department_id' => ['nullable', 'integer', InCompany::exists('departments')],
            'position_id'   => ['nullable', 'integer', InCompany::exists('positions')],
            'branch_id'     => ['nullable', 'integer', InCompany::exists('branches')],
            'hire_date'     => ['nullable', 'date'],
            'base_salary'   => ['sometimes', 'integer', 'min:0'],
            'status'        => ['sometimes', 'in:active,inactive,terminated'],
        ];
    }
}
