<?php

namespace App\Modules\Auth\Requests;

/** An existing user of another company: only the roles here are new. */
class JoinCompanyRequest extends StoreUserRequest
{
    public function rules(): array
    {
        return array_intersect_key(parent::rules(), array_flip(['roles', 'roles.*']));
    }
}
