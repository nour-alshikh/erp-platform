<?php

namespace App\Modules\HR\Requests;

use App\Rules\InCompany;
use Illuminate\Foundation\Http\FormRequest;

class StoreDepartmentRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'name'       => ['required', 'string', 'max:255'],
            'manager_id' => ['nullable', 'integer', InCompany::exists('employees')],
        ];
    }
}
