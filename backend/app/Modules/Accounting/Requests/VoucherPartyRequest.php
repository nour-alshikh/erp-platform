<?php

namespace App\Modules\Accounting\Requests;

use Illuminate\Foundation\Http\FormRequest;

class VoucherPartyRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'type'     => ['required', 'in:customer,vendor,employee'],
            'party_id' => ['sometimes', 'integer'],
        ];
    }
}
