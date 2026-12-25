<?php

namespace App\Modules\Sales\Requests;

use App\Rules\ExchangeRate;
use App\Rules\InCompany;
use Illuminate\Foundation\Http\FormRequest;

class ConfirmInvoiceRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'warehouse_id' => ['required', 'integer', InCompany::exists('warehouses')],
            'due_date'     => ['nullable', 'date_format:Y-m-d'],
            'exchange_rate' => ['nullable', ...ExchangeRate::rules()],
            'override_credit_limit' => ['sometimes', 'boolean'],
        ];
    }

    /** Asking for it is not enough: without the permission the limit still applies. */
    public function overridesCreditLimit(): bool
    {
        return $this->boolean('override_credit_limit') && $this->user()->can('override-credit-limit');
    }
}
