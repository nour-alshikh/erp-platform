<?php

namespace App\Modules\Reports\Exports;

use Maatwebsite\Excel\Concerns\FromArray;
use Maatwebsite\Excel\Concerns\WithColumnFormatting;
use Maatwebsite\Excel\Concerns\WithColumnWidths;
use Maatwebsite\Excel\Concerns\WithCustomCsvSettings;
use Maatwebsite\Excel\Concerns\WithCustomValueBinder;
use Maatwebsite\Excel\Concerns\WithEvents;
use Maatwebsite\Excel\Concerns\WithStrictNullComparison;
use Maatwebsite\Excel\Concerns\WithTitle;
use Maatwebsite\Excel\Events\AfterSheet;
use PhpOffice\PhpSpreadsheet\Cell\Cell;
use PhpOffice\PhpSpreadsheet\Cell\Coordinate;
use PhpOffice\PhpSpreadsheet\Cell\DataType;
use PhpOffice\PhpSpreadsheet\Cell\DefaultValueBinder;

class TableExport extends DefaultValueBinder implements FromArray, WithColumnFormatting, WithColumnWidths, WithCustomCsvSettings, WithCustomValueBinder, WithEvents, WithStrictNullComparison, WithTitle
{
    private const MAX_WIDTH = 50;

    /**
     * @param Column[] $columns
     * @param array<int, array<int, string|int|float|null>> $rows
     */
    public function __construct(
        private readonly string $title,
        private readonly array $columns,
        private readonly array $rows,
        private readonly bool $csv,
    ) {}

    public function array(): array
    {
        return [array_map(fn (Column $column) => __($column->heading), $this->columns), ...$this->rows];
    }

    /** Sheet names have at most 31 characters, and some are not allowed. */
    public function title(): string
    {
        return mb_substr(str_replace(['*', ':', '/', '\\', '?', '[', ']'], ' ', __($this->title)), 0, 31);
    }

    /** Text stays text: a barcode keeps its zeros, and a name that starts with "=" never runs as a formula. */
    public function bindValue(Cell $cell, mixed $value): bool
    {
        if (! is_string($value)) {
            return parent::bindValue($cell, $value);
        }
        // A CSV has no types, so there the formula is stopped with a quote. "+20 100…" is only a phone number.
        if ($this->csv && preg_match('/^[=+\-@\t\r]/', $value) && ! preg_match('/^[+\-][\d\s]+$/', $value)) {
            $value = "'".$value;
        }
        $cell->setValueExplicit($value, DataType::TYPE_STRING);

        return true;
    }

    public function columnFormats(): array
    {
        $formats = [];
        foreach ($this->columns as $i => $column) {
            if ($column->type === 'money') {
                $formats[$this->letter($i)] = $this->csv ? '0.00' : '#,##0.00';
            }
        }

        return $formats;
    }

    /** Measured here, because letting the library do it is slow on long lists. */
    public function columnWidths(): array
    {
        $widths = [];
        foreach ($this->columns as $i => $column) {
            $longest = mb_strlen(__($column->heading));
            foreach ($this->rows as $row) {
                $longest = max($longest, mb_strlen((string) $row[$i]));
            }
            $widths[$this->letter($i)] = min($longest + 4, self::MAX_WIDTH);
        }

        return $widths;
    }

    public function registerEvents(): array
    {
        return [AfterSheet::class => function (AfterSheet $event) {
            $sheet = $event->sheet->getDelegate();
            $sheet->setRightToLeft(app()->getLocale() === 'ar');
            $sheet->getStyle('1:1')->getFont()->setBold(true);
            $sheet->freezePane('A2');
        }];
    }

    /** The byte order mark is what makes Excel read Arabic correctly. */
    public function getCsvSettings(): array
    {
        return ['use_bom' => true, 'output_encoding' => 'UTF-8'];
    }

    private function letter(int $index): string
    {
        return Coordinate::stringFromColumnIndex($index + 1);
    }
}
