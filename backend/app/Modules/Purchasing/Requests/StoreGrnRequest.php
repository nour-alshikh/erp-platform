<?php

namespace App\Modules\Purchasing\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreGrnRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'purchase_order_id'      => ['required', 'integer', 'exists:purchase_orders,id'],
            'warehouse_id'           => ['required', 'integer', 'exists:warehouses,id'],
            'date'                   => ['required', 'date'],
            'due_date'               => ['nullable', 'date', 'after_or_equal:date'],
            'notes'                  => ['nullable', 'string'],
            'lines'                  => ['required', 'array', 'min:1'],
            'lines.*.product_id'     => ['required', 'integer', 'exists:products,id'],
            'lines.*.qty_received'   => ['required', 'integer', 'min:1'],
            'lines.*.unit_cost'      => ['required', 'integer', 'min:0'],
            // Left out: the rate of the order.
            'lines.*.tax_rate'   => ['nullable', 'numeric', 'decimal:0,2', 'between:0,100'],
        ];
    }
}
