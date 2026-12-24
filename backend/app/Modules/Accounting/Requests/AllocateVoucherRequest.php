<?php

namespace App\Modules\Accounting\Requests;

use Illuminate\Foundation\Http\FormRequest;

class AllocateVoucherRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'date'                      => ['required', 'date_format:Y-m-d'],
            'allocations'               => ['required', 'array', 'min:1'],
            'allocations.*.document_id' => ['required', 'integer', 'distinct'],
            'allocations.*.amount'      => ['required', 'integer', 'min:1'],
        ];
    }
}
