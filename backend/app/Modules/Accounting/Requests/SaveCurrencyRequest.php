<?php

namespace App\Modules\Accounting\Requests;

use App\Rules\ExchangeRate;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveCurrencyRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            // Documents hold the code, so it cannot change later.
            'code' => $this->route('currency') ? ['prohibited'] : ['required', 'string', 'regex:/^[A-Z]{3}$/', Rule::unique('currencies', 'code')
                ->where('company_id', $this->user()->company_id)->whereNull('deleted_at')],
            'name'          => ['required', 'string', 'max:100'],
            'exchange_rate' => ['required', ...ExchangeRate::rules()],
        ];
    }

    public function messages(): array
    {
        return ['code.regex' => __('The currency must be a 3-letter code such as EGP or USD.')];
    }
}
