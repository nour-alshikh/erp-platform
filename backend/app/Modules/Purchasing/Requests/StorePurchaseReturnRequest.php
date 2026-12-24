<?php

namespace App\Modules\Purchasing\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StorePurchaseReturnRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'grn_id'              => ['required', 'integer'],
            'date'                => ['required', 'date_format:Y-m-d'],
            'notes'               => ['nullable', 'string', 'max:1000'],
            'lines'               => ['required', 'array', 'min:1'],
            'lines.*.grn_line_id' => ['required', 'integer', 'distinct'],
            'lines.*.qty'         => ['required', 'integer', 'min:1'],
        ];
    }
}
