<?php

namespace App\Modules\Accounting\Requests;

use Illuminate\Foundation\Http\FormRequest;

class RefundReturnRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'date'      => ['required', 'date_format:Y-m-d'],
            'amount'    => ['required', 'integer', 'min:1'],
            'method'    => ['required', 'in:cash,bank,cheque,card'],
            'reference' => ['nullable', 'string', 'max:100'],
            'notes'     => ['nullable', 'string', 'max:1000'],
        ];
    }
}
