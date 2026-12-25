<?php

namespace App\Modules\Accounting\Requests;

use App\Rules\ExchangeRate;
use App\Rules\InCompany;
use Illuminate\Foundation\Http\FormRequest;

class StoreVoucherRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'type'                      => ['required', 'in:receipt,payment'],
            'date'                      => ['required', 'date_format:Y-m-d'],
            'amount'                    => ['required', 'integer', 'min:1'],
            ...ExchangeRate::ofDocument(),
            'method'                    => ['required', 'in:cash,bank,cheque,card'],
            'reference'                 => ['nullable', 'string', 'max:100'],
            'notes'                     => ['nullable', 'string', 'max:1000'],
            'branch_id'                 => ['nullable', 'integer', InCompany::exists('branches')],
            'cash_account_id'           => ['required', 'integer'],
            'party_type'                => ['nullable', 'in:customer,vendor,employee'],
            'party_id'                  => ['nullable', 'required_with:party_type', 'integer'],
            'counter_account_id'        => ['nullable', 'required_without:party_type', 'prohibits:party_type', 'integer'],
            'allocations'               => ['nullable', 'array'],
            'allocations.*.document_id' => ['required', 'integer', 'distinct'],
            'allocations.*.amount'      => ['required', 'integer', 'min:1'],
        ];
    }

    public function messages(): array
    {
        return ['counter_account_id.required_without' => __('Choose a party or an account.')];
    }
}
