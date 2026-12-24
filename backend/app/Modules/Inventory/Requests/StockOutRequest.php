<?php

namespace App\Modules\Inventory\Requests;

use App\Rules\InCompany;
use Illuminate\Foundation\Http\FormRequest;

class StockOutRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'product_id'   => ['required', 'integer', InCompany::exists('products')],
            'warehouse_id' => ['required', 'integer', InCompany::exists('warehouses')],
            'qty'          => ['required', 'integer', 'min:1'],
            'date'         => ['nullable', 'date'],
        ];
    }
}
