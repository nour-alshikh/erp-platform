<?php

namespace App\Modules\Assets\Requests;

use App\Rules\InCompany;
use Illuminate\Foundation\Http\FormRequest;

class DisposeAssetRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'type'            => ['required', 'in:sold,scrapped'],
            'date'            => ['required', 'date_format:Y-m-d', 'before_or_equal:today'],
            // Before VAT.
            'price'           => ['nullable', 'required_if:type,sold', 'integer', 'min:1'],
            'tax_rate'        => ['nullable', 'numeric', 'decimal:0,2', 'between:0,100'],
            'cash_account_id' => ['nullable', 'required_if:type,sold', 'integer', InCompany::exists('accounts')],
        ];
    }
}
