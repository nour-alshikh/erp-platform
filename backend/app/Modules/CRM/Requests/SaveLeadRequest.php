<?php

namespace App\Modules\CRM\Requests;

use App\Modules\CRM\Models\Lead;
use App\Rules\UserInCompany;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveLeadRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'name'         => ['required', 'string', 'max:255'],
            'company_name' => ['nullable', 'string', 'max:255'],
            'phone'        => ['nullable', 'string', 'max:50'],
            'email'        => ['nullable', 'email', 'max:255'],
            'source'       => ['nullable', Rule::in(Lead::SOURCES)],
            'notes'        => ['nullable', 'string', 'max:2000'],
            'assigned_to'  => ['nullable', 'integer', UserInCompany::exists()],
        ];
    }
}
