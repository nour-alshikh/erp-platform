<?php

namespace App\Modules\CRM\Requests;

use App\Modules\CRM\Models\FollowUp;
use App\Rules\UserInCompany;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveFollowUpRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'type'        => ['required', Rule::in(FollowUp::TYPES)],
            'due_on'      => ['required', 'date_format:Y-m-d'],
            'notes'       => ['nullable', 'string', 'max:2000'],
            'assigned_to' => ['nullable', 'integer', UserInCompany::exists()],
        ];
    }
}
