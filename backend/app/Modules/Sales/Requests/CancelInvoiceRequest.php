<?php

namespace App\Modules\Sales\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CancelInvoiceRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            // Left out: the goods go back to the warehouse they left from.
            'warehouse_id' => ['nullable', 'integer', Rule::exists('warehouses', 'id')
                ->where('company_id', $this->user()->company_id)->whereNull('deleted_at')],
        ];
    }
}
