<?php

namespace App\Modules\Purchasing\Requests;

use App\Rules\ExchangeRate;
use App\Rules\InCompany;
use Illuminate\Foundation\Http\FormRequest;

class StorePurchaseOrderRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'vendor_id'          => ['required', 'integer', InCompany::exists('vendors')],
            'date'               => ['required', 'date'],
            'notes'              => ['nullable', 'string'],
            ...ExchangeRate::currency(),
            'lines'              => ['required', 'array', 'min:1'],
            'lines.*.product_id' => ['required', 'integer', InCompany::exists('products')],
            'lines.*.qty'        => ['required', 'integer', 'min:1'],
            'lines.*.unit_cost'  => ['required', 'integer', 'min:0'],
            // Left out: the rate of the product.
            'lines.*.tax_rate'   => ['nullable', 'numeric', 'decimal:0,2', 'between:0,100'],
        ];
    }
}
