<?php

namespace App\Modules\Reports\Exports;

use Closure;

/** One column of an exported list. The value is a path such as `customer.name`, or a function of the row. */
final class Column
{
    private function __construct(
        public readonly string $heading,
        public readonly string|Closure $value,
        public readonly string $type,
    ) {}

    public static function text(string $heading, string|Closure $value): self
    {
        return new self($heading, $value, 'text');
    }

    /** Cents. Written as a number with two decimals, so it can be added up. */
    public static function money(string $heading, string|Closure $value): self
    {
        return new self($heading, $value, 'money');
    }

    public static function number(string $heading, string|Closure $value): self
    {
        return new self($heading, $value, 'number');
    }

    public static function date(string $heading, string|Closure $value): self
    {
        return new self($heading, $value, 'date');
    }

    public static function time(string $heading, string|Closure $value): self
    {
        return new self($heading, $value, 'time');
    }

    /** A value such as partially_received, written as "Partially received" in the user's language. */
    public static function choice(string $heading, string|Closure $value): self
    {
        return new self($heading, $value, 'choice');
    }

    public function of(mixed $row): string|int|float|null
    {
        $value = is_string($this->value) ? data_get($row, $this->value) : ($this->value)($row);

        if ($value === null || $value === '') {
            return null;
        }

        return match ($this->type) {
            'money'  => (int) $value / 100,
            'number' => $value + 0,
            'date'   => $value instanceof \DateTimeInterface ? $value->format('Y-m-d') : substr((string) $value, 0, 10),
            'time'   => $value instanceof \DateTimeInterface ? $value->format('Y-m-d H:i') : (string) $value,
            'choice' => __(ucfirst(str_replace('_', ' ', (string) $value))),
            default  => (string) $value,
        };
    }
}
