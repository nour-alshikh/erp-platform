<?php

namespace App\Modules\Purchasing\Requests;

use App\Rules\ExchangeRate;
use App\Rules\InCompany;
use Illuminate\Foundation\Http\FormRequest;

class StoreGrnRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'purchase_order_id'      => ['required', 'integer', InCompany::exists('purchase_orders')],
            'warehouse_id'           => ['required', 'integer', InCompany::exists('warehouses')],
            'date'                   => ['required', 'date'],
            'due_date'               => ['nullable', 'date', 'after_or_equal:date'],
            // Used when the order is in another currency. Left out: today's rate.
            'exchange_rate' => ['nullable', ...ExchangeRate::rules()],
            'notes'                  => ['nullable', 'string'],
            'lines'                  => ['required', 'array', 'min:1'],
            'lines.*.product_id'     => ['required', 'integer', InCompany::exists('products')],
            'lines.*.qty_received'   => ['required', 'integer', 'min:1'],
            'lines.*.unit_cost'      => ['required', 'integer', 'min:0'],
            // Left out: the rate of the order.
            'lines.*.tax_rate'   => ['nullable', 'numeric', 'decimal:0,2', 'between:0,100'],
        ];
    }
}
