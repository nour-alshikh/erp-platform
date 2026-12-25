<?php

namespace App\Modules\Manufacturing\Requests;

use App\Rules\InCompany;
use Illuminate\Foundation\Http\FormRequest;

class SaveBomRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'qty'                => ['required', 'integer', 'min:1', 'max:1000000'],
            'labour_cost'        => ['nullable', 'integer', 'min:0', 'max:100000000000'],
            'notes'              => ['nullable', 'string', 'max:2000'],
            'lines'              => ['required', 'array', 'min:1', 'max:200'],
            'lines.*.product_id' => ['required', 'integer', 'distinct', InCompany::exists('products')],
            'lines.*.qty'        => ['required', 'integer', 'min:1', 'max:1000000'],
        ];
    }
}
