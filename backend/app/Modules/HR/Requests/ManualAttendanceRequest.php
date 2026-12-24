<?php

namespace App\Modules\HR\Requests;

use App\Rules\InCompany;
use Illuminate\Foundation\Http\FormRequest;

class ManualAttendanceRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'employee_id' => ['required', 'integer', InCompany::exists('employees')],
            'date'        => ['required', 'date'],
            'clock_in'    => ['nullable', 'date_format:H:i'],
            'clock_out'   => ['nullable', 'date_format:H:i'],
            'type'        => ['required', 'in:present,absent,leave'],
        ];
    }
}
