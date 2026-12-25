<?php

namespace App\Modules\Sales\Requests;

use App\Rules\ExchangeRate;
use App\Rules\InCompany;
use Illuminate\Foundation\Http\FormRequest;

class StoreQuotationRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'customer_id'        => ['required', 'integer', InCompany::exists('customers')],
            'opportunity_id'     => ['nullable', 'integer', InCompany::exists('opportunities')],
            'date'               => ['required', 'date'],
            'valid_until'        => ['nullable', 'date', 'after_or_equal:date'],
            'notes'              => ['nullable', 'string'],
            ...ExchangeRate::currency(),
            'lines'              => ['required', 'array', 'min:1'],
            'lines.*.product_id' => ['required', 'integer', InCompany::exists('products')],
            'lines.*.qty'        => ['required', 'integer', 'min:1'],
            'lines.*.unit_price' => ['required', 'integer', 'min:0'],
            'lines.*.discount'   => ['nullable', 'integer', 'min:0'],
        ];
    }
}
