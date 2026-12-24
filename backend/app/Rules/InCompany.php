<?php

namespace App\Rules;

use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Exists;

/** The id must be a record of the company being worked in. A plain `exists` would accept one of another company. */
final class InCompany
{
    public static function exists(string $table): Exists
    {
        return Rule::exists($table, 'id')->where('company_id', auth()->user()?->company_id)->whereNull('deleted_at');
    }
}
