<?php

namespace App\Modules\Auth\Requests;

use App\Modules\Auth\Support\Permissions;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveRoleRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'name'          => [
                'required', 'string', 'max:100',
                Rule::unique('roles', 'name')->where('guard_name', 'sanctum')->ignore($this->route('role')),
            ],
            'permissions'   => ['required', 'array', 'min:1'],
            'permissions.*' => ['string', 'distinct', Rule::in(Permissions::all())],
        ];
    }

    public function messages(): array
    {
        return ['permissions.required' => __('Choose at least one permission.')];
    }
}
