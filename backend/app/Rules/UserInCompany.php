<?php

namespace App\Rules;

use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Exists;

/** The id must be a user who can open the company being worked in. Users are shared, so InCompany does not fit them. */
final class UserInCompany
{
    public static function exists(): Exists
    {
        return Rule::exists('company_user', 'user_id')->where('company_id', auth()->user()?->company_id);
    }
}
