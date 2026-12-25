<?php

namespace App\Modules\Purchasing\Requests;

use App\Rules\ExchangeRate;
use App\Rules\InCompany;
use Illuminate\Foundation\Http\FormRequest;

class StorePaymentMadeRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'vendor_bill_id' => ['required', 'integer', InCompany::exists('vendor_bills')],
            'amount'         => ['required', 'integer', 'min:1'],
            'exchange_rate' => ['nullable', ...ExchangeRate::rules()],
            'date'           => ['required', 'date_format:Y-m-d'],
            'method'         => ['sometimes', 'in:cash,bank,cheque,card'],
            'reference'      => ['nullable', 'string', 'max:100'],
            'notes'          => ['nullable', 'string'],
        ];
    }
}
