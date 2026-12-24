<?php

namespace App\Modules\HR\Requests;

use App\Rules\InCompany;
use Illuminate\Foundation\Http\FormRequest;

class StorePositionRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'name'          => ['required', 'string', 'max:255'],
            'department_id' => ['required', 'integer', InCompany::exists('departments')],
        ];
    }
}
