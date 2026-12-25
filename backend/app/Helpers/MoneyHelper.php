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
     * already taken for $taken cents. The parts always add up to the whole amount, whatever the rounding,
     * even when some of them were cancelled in between.
     */
    public static function share(int $amount, int $qty, int $before, int $taken, int $take): int
    {
        return max(intdiv($amount * ($before + $take), $qty) - $taken, 0);
    }

    /** A percentage of an amount, rounded to the nearest cent. Rates have up to two decimals: 14 or 2.75. */
    public static function percent(int $amount, float $rate): int
    {
        return intdiv($amount * (int) round($rate * 100) + 5000, 10000);
    }

    /** An amount in another currency, in the company's. $rate is what one unit is worth. */
    public static function convert(int $cents, float|string $rate): int
    {
        return (int) round($cents * (float) $rate);
    }

    /**
     * The value in the books of $amount out of an open balance. The last part takes whatever is left, so a
     * balance that reaches zero in its own currency also reaches zero in the books.
     */
    public static function release(int $amount, int $open, int $baseOpen, float|string $rate): int
    {
        return $amount === $open ? $baseOpen : min(self::convert($amount, $rate), $baseOpen);
    }

    /** Convert a display value to cents integer: "99.99" → 9999 */
    public static function toCents(float|string $value): int
    {
        return (int) round((float) $value * 100);
    }
}
