<?php

namespace App\Helpers;

/** Spells out money amounts for printed documents, up to 999 billion. The screens use frontend/lib/utils/words.ts. */
class AmountInWords
{
    private const EN_ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
        'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];

    private const EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

    private const EN_SCALES = ['', 'thousand', 'million', 'billion'];

    private const AR_ONES = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة', 'أحد عشر',
        'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];

    private const AR_TENS = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];

    private const AR_HUNDREDS = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];

    /** [one, two, 3–10, 11 and above] */
    private const AR_SCALES = [[], ['ألف', 'ألفان', 'آلاف', 'ألف'], ['مليون', 'مليونان', 'ملايين', 'مليون'], ['مليار', 'ملياران', 'مليارات', 'مليار']];

    public static function format(int $cents, string $currency, string $locale): string
    {
        return $locale === 'ar' ? self::arabic($cents, $currency) : self::english($cents, $currency);
    }

    /** 125050 → "One thousand two hundred fifty and 50/100 USD only" */
    public static function english(int $cents, string $currency = ''): string
    {
        $words = array_map(
            fn (array $group) => trim(self::englishGroup($group[0]).' '.self::EN_SCALES[$group[1]]),
            self::groups(intdiv($cents, 100)),
        );
        $text = (implode(' ', $words) ?: 'zero').($cents % 100 ? ' and '.self::cents($cents) : '');

        return self::tidy(ucfirst($text)." {$currency} only");
    }

    /** 125050 → "فقط ألف ومائتان وخمسون و50/100 USD لا غير" */
    public static function arabic(int $cents, string $currency = ''): string
    {
        $words = array_map(fn (array $group) => self::arabicScaled(...$group), self::groups(intdiv($cents, 100)));
        $text  = (implode(' و', $words) ?: 'صفر').($cents % 100 ? ' و'.self::cents($cents) : '');

        return self::tidy("فقط {$text} {$currency} لا غير");
    }

    /** Splits 1234567 into [[1, 2], [234, 1], [567, 0]]: value and scale, largest first, without zeros. */
    private static function groups(int $number): array
    {
        $groups = [];
        for ($scale = 0; $number > 0; $scale++, $number = intdiv($number, 1000)) {
            if ($number % 1000) {
                array_unshift($groups, [$number % 1000, $scale]);
            }
        }

        return $groups;
    }

    private static function englishGroup(int $number): string
    {
        $rest = $number % 100;
        $tens = $rest < 20
            ? self::EN_ONES[$rest]
            : implode('-', array_filter([self::EN_TENS[intdiv($rest, 10)], self::EN_ONES[$rest % 10]]));

        return trim(($number >= 100 ? self::EN_ONES[intdiv($number, 100)].' hundred ' : '').$tens);
    }

    private static function arabicGroup(int $number): string
    {
        $rest = $number % 100;
        $tens = $rest < 20 ? [self::AR_ONES[$rest]] : [self::AR_ONES[$rest % 10], self::AR_TENS[intdiv($rest, 10)]];

        return implode(' و', array_filter([self::AR_HUNDREDS[intdiv($number, 100)], ...$tens]));
    }

    private static function arabicScaled(int $number, int $scale): string
    {
        if ($scale === 0) {
            return self::arabicGroup($number);
        }

        [$one, $two, $few, $many] = self::AR_SCALES[$scale];
        $rest  = $number % 100;
        $exact = match ($rest) {
            1       => $one,
            2       => $two,
            default => null,
        };
        if ($exact) {
            return $number > 100 ? self::AR_HUNDREDS[intdiv($number, 100)]." {$many} و{$exact}" : $exact;
        }

        return self::arabicGroup($number).' '.($rest >= 3 && $rest <= 10 ? $few : $many);
    }

    private static function cents(int $cents): string
    {
        return sprintf('%02d/100', $cents % 100);
    }

    private static function tidy(string $text): string
    {
        return preg_replace('/\s+/u', ' ', $text);
    }
}
