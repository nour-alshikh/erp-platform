<?php

namespace App\Modules\Assets\Requests;

use App\Modules\Assets\Models\FixedAsset;
use App\Rules\InCompany;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** What describes an asset and how it loses value. It can be changed later. */
class SaveAssetRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'name'              => ['required', 'string', 'max:255'],
            'category'          => ['required', Rule::in(FixedAsset::CATEGORIES)],
            'serial_number'     => ['nullable', 'string', 'max:100'],
            'notes'             => ['nullable', 'string', 'max:1000'],
            'branch_id'         => ['nullable', 'integer', InCompany::exists('branches')],
            // Empty for what does not lose value.
            'life_months'       => ['nullable', 'integer', 'between:1,1200'],
            'salvage_value'     => ['nullable', 'integer', 'min:0'],
            'depreciation_from' => ['nullable', 'date_format:Y-m-d'],
        ];
    }
}
