<?php

namespace App\Modules\Inventory\Requests;

use App\Rules\InCompany;
use Illuminate\Foundation\Http\FormRequest;

class StockTransferRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'product_id'        => ['required', 'integer', InCompany::exists('products')],
            'from_warehouse_id' => ['required', 'integer', InCompany::exists('warehouses')],
            'to_warehouse_id'   => ['required', 'integer', InCompany::exists('warehouses'), 'different:from_warehouse_id'],
            'qty'               => ['required', 'integer', 'min:1'],
            'date'              => ['nullable', 'date'],
        ];
    }
}
