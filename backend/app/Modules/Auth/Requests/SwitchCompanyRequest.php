<?php

namespace App\Modules\Auth\Requests;

use Illuminate\Foundation\Http\FormRequest;

class SwitchCompanyRequest extends FormRequest
{
    public function rules(): array
    {
        return ['company_id' => ['required', 'integer']];
    }
}
