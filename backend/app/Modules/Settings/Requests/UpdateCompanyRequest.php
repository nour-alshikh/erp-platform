<?php

namespace App\Modules\Settings\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateCompanyRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'name'                    => ['required', 'string', 'max:255'],
            'address'                 => ['nullable', 'string', 'max:1000'],
            'tax_number'              => ['nullable', 'string', 'max:50'],
            'currency'                => ['required', 'string', 'regex:/^[A-Z]{3}$/'],
            'tax_rate'                => ['sometimes', 'required', 'numeric', 'decimal:0,2', 'between:0,100'],
            'fiscal_year_start_month' => ['required', 'integer', 'between:1,12'],
        ];
    }

    public function messages(): array
    {
        return ['currency.regex' => __('The currency must be a 3-letter code such as EGP or USD.')];
    }
}
