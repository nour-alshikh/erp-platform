<?php

namespace App\Helpers;

class MoneyHelper
{
    /** Format integer cents to display string: 9999 → "99.99" */
    public static function format(int $cents, string $currency = ''): string
    {
        $formatted = number_format($cents / 100, 2);
        return $currency ? "{$currency} {$formatted}" : $formatted;
    }

    /**
     * The part of a line's amount that belongs to $take of its $qty units, after $before units were
     * already taken. The parts always add up to the whole amount, whatever the rounding.
     */
    public static function share(int $amount, int $qty, int $before, int $take): int
    {
        return intdiv($amount * ($before + $take), $qty) - intdiv($amount * $before, $qty);
    }

    /** Convert a display value to cents integer: "99.99" → 9999 */
    public static function toCents(float|string $value): int
    {
        return (int) round((float) $value * 100);
    }
}
