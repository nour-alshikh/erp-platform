<?php

namespace App\Modules\Manufacturing\Requests;

use App\Rules\InCompany;
use Illuminate\Foundation\Http\FormRequest;

class SaveOrderRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'warehouse_id' => ['required', 'integer', InCompany::exists('warehouses')],
            'qty'          => ['required', 'integer', 'min:1', 'max:1000000'],
            'date'         => ['required', 'date_format:Y-m-d'],
            'notes'        => ['nullable', 'string', 'max:2000'],
            'reserve_materials' => ['sometimes', 'boolean'],
        ];
    }
}
