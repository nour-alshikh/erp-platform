<?php

namespace App\Modules\HR\Requests;

use App\Rules\InCompany;
use Illuminate\Foundation\Http\FormRequest;

class UpdatePositionRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'name'          => ['sometimes', 'string', 'max:255'],
            'department_id' => ['sometimes', 'integer', InCompany::exists('departments')],
        ];
    }
}
