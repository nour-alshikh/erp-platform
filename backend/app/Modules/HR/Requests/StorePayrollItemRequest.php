<?php

namespace App\Modules\HR\Requests;

use App\Modules\HR\Models\PayrollItem;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StorePayrollItemRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'employee_id' => ['required', 'integer'],
            'category'    => ['required', Rule::in(array_keys(PayrollItem::MANUAL))],
            'description' => ['nullable', 'string', 'max:255'],
            // 0 is only for an advance: take nothing from this salary.
            'amount'      => ['required', 'integer', $this->input('category') === 'advance' ? 'min:0' : 'min:1'],
        ];
    }
}
