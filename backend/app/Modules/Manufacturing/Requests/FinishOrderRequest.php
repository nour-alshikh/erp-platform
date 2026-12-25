<?php

namespace App\Modules\Manufacturing\Requests;

use App\Rules\InCompany;
use Illuminate\Foundation\Http\FormRequest;

class FinishOrderRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'date'             => ['required', 'date_format:Y-m-d', 'before_or_equal:today'],
            'produced_qty'     => ['required', 'integer', 'min:1', 'max:1000000'],
            'labour_cost'      => ['nullable', 'integer', 'min:0', 'max:100000000000'],
            // What was really used, for the lines of this order. The others are used as planned.
            'lines'            => ['sometimes', 'array'],
            'lines.*.id'       => ['required', 'integer', 'distinct', InCompany::exists('manufacturing_order_lines')],
            'lines.*.used_qty' => ['required', 'integer', 'min:0', 'max:1000000'],
        ];
    }
}
