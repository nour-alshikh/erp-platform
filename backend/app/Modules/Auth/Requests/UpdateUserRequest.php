<?php

namespace App\Modules\Auth\Requests;

use Illuminate\Validation\Rules\Password;

class UpdateUserRequest extends StoreUserRequest
{
    /** An empty password keeps the current one. */
    public function rules(): array
    {
        return [
            'password'  => ['nullable', 'string', Password::min(8)],
            'is_active' => ['required', 'boolean'],
        ] + parent::rules();
    }

    protected function uniqueEmail()
    {
        return parent::uniqueEmail()->ignore((int) $this->route('user'));
    }
}
