<?php

namespace App\Rules;

/** How much of the company's currency one unit of another currency is worth. */
final class ExchangeRate
{
    /** @return string[] */
    public static function rules(): array
    {
        return ['numeric', 'decimal:0,6', 'gt:0', 'max:1000000'];
    }

    /** The optional currency of a document. Left out: the company's own. @return array<string, string[]> */
    public static function ofDocument(): array
    {
        return self::currency() + ['exchange_rate' => ['nullable', ...self::rules()]];
    }

    /** @return array<string, string[]> */
    public static function currency(): array
    {
        return ['currency' => ['nullable', 'string', 'regex:/^[A-Z]{3}$/']];
    }
}
