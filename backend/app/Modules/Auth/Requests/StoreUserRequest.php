<?php

namespace App\Modules\Auth\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

class StoreUserRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'name'      => ['required', 'string', 'max:255'],
            'email'     => ['required', 'email', 'max:255', $this->uniqueEmail()],
            'password'  => ['required', 'string', Password::min(8)],
            'is_active' => ['sometimes', 'boolean'],
            'roles'     => ['required', 'array', 'min:1'],
            'roles.*'   => ['string', 'distinct', Rule::exists('roles', 'name')->where('guard_name', 'sanctum')],
        ];
    }

    public function messages(): array
    {
        return [
            // Deleted users keep their email because old documents still point to them.
            'email.unique'   => __('This email is already used by another user, or by a deleted one.'),
            'roles.required' => __('Choose at least one role.'),
        ];
    }

    protected function uniqueEmail()
    {
        return Rule::unique('users', 'email');
    }
}
