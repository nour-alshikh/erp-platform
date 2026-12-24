<?php

namespace App\Modules\POS\Requests;

use App\Rules\InCompany;
use Illuminate\Foundation\Http\FormRequest;

class CreateTransactionRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'pos_session_id'       => ['required', 'integer', InCompany::exists('pos_sessions')],
            'lines'                => ['required', 'array', 'min:1'],
            'lines.*.product_id'   => ['required', 'integer', InCompany::exists('products')],
            'lines.*.qty'          => ['required', 'integer', 'min:1'],
            'lines.*.unit_price'   => ['required', 'integer', 'min:0'],
            'lines.*.discount'     => ['nullable', 'integer', 'min:0'], // on the whole line
            'discount'             => ['nullable', 'integer', 'min:0'], // on the whole sale
            'payments'             => ['required', 'array', 'min:1'],
            'payments.*.method'    => ['required', 'in:cash,card'],
            'payments.*.amount'    => ['required', 'integer', 'min:1'],
        ];
    }
}
