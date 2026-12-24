<?php

namespace App\Modules\Accounting\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreBankAccountRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            // An account that is already in the chart of accounts, or the name of a new one.
            'account_id'     => ['nullable', 'integer'],
            'name'           => ['required_without:account_id', 'nullable', 'string', 'max:255'],
            'bank_name'      => ['nullable', 'string', 'max:255'],
            'account_number' => ['nullable', 'string', 'max:50'],
            'iban'           => ['nullable', 'string', 'max:34'],
        ];
    }
}
