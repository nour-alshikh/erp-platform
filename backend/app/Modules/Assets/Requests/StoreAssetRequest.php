<?php

namespace App\Modules\Assets\Requests;

use App\Rules\InCompany;
use Illuminate\Validation\Validator;

class StoreAssetRequest extends SaveAssetRequest
{
    public function rules(): array
    {
        return parent::rules() + [
            'source'               => ['required', 'in:cash,vendor,owned'],
            'purchase_date'        => ['required', 'date_format:Y-m-d', 'before_or_equal:today'],
            'cost'                 => ['required', 'integer', 'min:1'],
            'tax_rate'             => ['nullable', 'prohibited_if:source,owned', 'numeric', 'decimal:0,2', 'between:0,100'],
            'cash_account_id'      => ['nullable', 'required_if:source,cash', 'integer', InCompany::exists('accounts')],
            'vendor_id'            => ['nullable', 'required_if:source,vendor', 'integer', InCompany::exists('vendors')],
            'due_date'             => ['nullable', 'date_format:Y-m-d', 'after_or_equal:purchase_date'],
            // Only for what was already owned: when the books start with it, and where its value is now.
            'recorded_on'          => ['nullable', 'required_if:source,owned', 'prohibited_unless:source,owned', 'date_format:Y-m-d', 'after_or_equal:purchase_date', 'before_or_equal:today'],
            'opening_depreciation' => ['nullable', 'prohibited_unless:source,owned', 'integer', 'min:0'],
            'counter_account_id'   => ['nullable', 'prohibited_unless:source,owned', 'integer', InCompany::exists('accounts')],
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator) {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }
            $salvage = $this->input('life_months') ? (int) $this->input('salvage_value') : 0;
            if ($salvage + (int) $this->input('opening_depreciation') > (int) $this->input('cost')) {
                $validator->errors()->add('salvage_value', __('The final value and the depreciation already taken are more than the cost.'));
            }
            $recorded = $this->input('recorded_on') ?? $this->input('purchase_date');
            if ($this->input('depreciation_from') && $this->input('depreciation_from') < substr($recorded, 0, 8).'01') {
                $validator->errors()->add('depreciation_from', __('Depreciation cannot start before the month the asset was recorded.'));
            }
        }];
    }
}
