<?php

namespace App\Modules\HR\Requests;

use App\Rules\InCompany;
use Illuminate\Foundation\Http\FormRequest;

class ClockInRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'employee_id' => ['required', 'integer', InCompany::exists('employees')],
        ];
    }
}
