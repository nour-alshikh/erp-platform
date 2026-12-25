<?php

namespace App\Modules\CRM\Requests;

use App\Rules\UserInCompany;
use Illuminate\Foundation\Http\FormRequest;

class SaveOpportunityRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'title'       => ['required', 'string', 'max:255'],
            'amount'      => ['required', 'integer', 'min:0', 'max:100000000000000'],
            'expected_on' => ['nullable', 'date_format:Y-m-d'],
            'notes'       => ['nullable', 'string', 'max:2000'],
            'assigned_to' => ['nullable', 'integer', UserInCompany::exists()],
        ];
    }
}
