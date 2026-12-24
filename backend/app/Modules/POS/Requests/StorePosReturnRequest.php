<?php

namespace App\Modules\POS\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StorePosReturnRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'pos_transaction_id'              => ['required', 'integer'],
            'method'                          => ['required', 'in:cash,card'],
            'notes'                           => ['nullable', 'string', 'max:1000'],
            'lines'                           => ['required', 'array', 'min:1'],
            'lines.*.pos_transaction_line_id' => ['required', 'integer', 'distinct'],
            'lines.*.qty'                     => ['required', 'integer', 'min:1'],
        ];
    }
}
