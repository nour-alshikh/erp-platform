<?php

namespace App\Modules\Sales\Requests;

use App\Rules\ExchangeRate;
use App\Rules\InCompany;
use Illuminate\Foundation\Http\FormRequest;

class StorePaymentReceivedRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'invoice_id' => ['required', 'integer', InCompany::exists('invoices')],
            'amount'     => ['required', 'integer', 'min:1'],
            'exchange_rate' => ['nullable', ...ExchangeRate::rules()],
            'date'       => ['nullable', 'date_format:Y-m-d'],
            'method'     => ['nullable', 'string', 'in:cash,bank,cheque,card'],
            'reference'  => ['nullable', 'string', 'max:100'],
            'notes'      => ['nullable', 'string'],
        ];
    }
}
