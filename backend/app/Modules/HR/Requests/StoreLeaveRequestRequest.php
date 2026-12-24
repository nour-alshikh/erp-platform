<?php

namespace App\Modules\HR\Requests;

use App\Rules\InCompany;
use Illuminate\Foundation\Http\FormRequest;

class StoreLeaveRequestRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'employee_id'   => ['required', 'integer', InCompany::exists('employees')],
            'leave_type_id' => ['required', 'integer', InCompany::exists('leave_types')],
            'from_date'     => ['required', 'date'],
            'to_date'       => ['required', 'date', 'after_or_equal:from_date'],
            'notes'         => ['nullable', 'string', 'max:1000'],
        ];
    }
}
