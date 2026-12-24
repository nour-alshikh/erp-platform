<?php

namespace App\Modules\Sales\Requests;

use App\Rules\InCompany;
use Illuminate\Foundation\Http\FormRequest;

class CancelInvoiceRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            // Left out: the goods go back to the warehouse they left from.
            'warehouse_id' => ['nullable', 'integer', InCompany::exists('warehouses')],
        ];
    }
}
