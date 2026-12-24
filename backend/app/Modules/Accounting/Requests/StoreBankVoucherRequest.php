<?php

namespace App\Modules\Accounting\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreBankVoucherRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'line_id'            => ['required', 'integer'],
            'counter_account_id' => ['required_without:party_type', 'nullable', 'integer'],
            'party_type'         => ['nullable', 'in:customer,vendor,employee'],
            'party_id'           => ['required_with:party_type', 'nullable', 'integer'],
            'notes'              => ['nullable', 'string', 'max:1000'],
        ];
    }
}
