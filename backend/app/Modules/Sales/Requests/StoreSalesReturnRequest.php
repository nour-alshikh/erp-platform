<?php

namespace App\Modules\Sales\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreSalesReturnRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'invoice_id'              => ['required', 'integer'],
            'warehouse_id'            => ['required', 'integer', Rule::exists('warehouses', 'id')
                ->where('company_id', $this->user()->company_id)->whereNull('deleted_at')],
            'date'                    => ['required', 'date_format:Y-m-d'],
            'notes'                   => ['nullable', 'string', 'max:1000'],
            'lines'                   => ['required', 'array', 'min:1'],
            'lines.*.invoice_line_id' => ['required', 'integer', 'distinct'],
            'lines.*.qty'             => ['required', 'integer', 'min:1'],
        ];
    }
}
