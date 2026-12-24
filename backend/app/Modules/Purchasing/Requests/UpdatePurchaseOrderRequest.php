<?php

namespace App\Modules\Purchasing\Requests;

use App\Rules\InCompany;
use Illuminate\Foundation\Http\FormRequest;

class UpdatePurchaseOrderRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'vendor_id' => ['sometimes', 'integer', InCompany::exists('vendors')],
            'date'      => ['sometimes', 'date'],
            'notes'     => ['nullable', 'string'],
        ];
    }
}
