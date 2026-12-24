<?php

namespace App\Modules\Accounting\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Validation\ValidationException;
use PhpOffice\PhpSpreadsheet\Cell\Cell;
use PhpOffice\PhpSpreadsheet\IOFactory;
use PhpOffice\PhpSpreadsheet\Shared\Date;
use Throwable;

/**
 * Reads the statement file a bank gives (CSV or Excel). Every bank orders its columns in its own way, so
 * this first guesses what each column is, and the user corrects the guess before the file is imported.
 */
class BankFileReader
{
    public const ROLES = ['date', 'description', 'reference', 'amount', 'money_in', 'money_out'];

    public const DATE_ORDERS = ['dmy', 'mdy', 'ymd'];

    private const MAX_ROWS = 5000;

    private const MAX_COLUMNS = 30;

    /** Words found in column titles. Checked in this order: "transaction date" is a date, not a description. */
    private const TITLES = [
        'date'        => ['date', 'تاريخ'],
        'money_out'   => ['debit', 'withdraw', 'money out', 'paid out', 'مدين', 'سحب', 'مسحوب', 'خصم'],
        'money_in'    => ['credit', 'deposit', 'money in', 'paid in', 'دائن', 'إيداع', 'ايداع', 'اضافة', 'إضافة'],
        'amount'      => ['amount', 'مبلغ', 'قيمة'],
        'reference'   => ['reference', 'ref', 'cheque', 'check no', 'مرجع', 'شيك'],
        'description' => ['description', 'details', 'narrative', 'particulars', 'transaction', 'memo', 'بيان', 'تفاصيل', 'وصف'],
    ];

    /** @return array{rows: array, header_row: int, columns: array<string, int>, date_order: string, total_rows: int} */
    public function preview(UploadedFile $file): array
    {
        $rows    = $this->rows($file);
        $header  = 0;
        $columns = [];

        foreach (array_slice($rows, 0, 30, true) as $index => $row) {
            $guess = $this->guessColumns($row);
            if (isset($guess['date']) && count($guess) > count($columns)) {
                [$header, $columns] = [$index, $guess];
            }
        }

        return [
            'rows'       => array_slice($rows, 0, $header + 9),
            'header_row' => $header,
            'columns'    => $columns,
            'date_order' => $this->guessDateOrder(array_slice($rows, $header + 1), $columns['date'] ?? null),
            'total_rows' => count($rows) - $header - 1,
        ];
    }

    /**
     * Rows without a date or an amount (totals, notes, empty rows) are left out. A mistake in choosing the
     * columns cannot pass unseen, because the total must agree with the balances of the statement.
     *
     * @param  array<string, int>  $columns  role => column index
     * @return array<int, array{date: string, description: ?string, reference: ?string, amount: int}>
     */
    public function lines(UploadedFile $file, int $headerRow, array $columns, string $dateOrder): array
    {
        $lines = [];

        foreach (array_slice($this->rows($file), $headerRow + 1, null, true) as $index => $row) {
            $cell   = fn (string $role) => isset($columns[$role]) ? ($row[$columns[$role]] ?? '') : '';
            $amount = isset($columns['amount'])
                ? $this->cents($cell('amount'), $index)
                : abs($this->cents($cell('money_in'), $index)) - abs($this->cents($cell('money_out'), $index));

            if ($amount === 0 || ! preg_match('/\p{Nd}/u', $cell('date'))) {
                continue;
            }

            $lines[] = [
                'date'        => $this->date($cell('date'), $dateOrder)
                    ?? throw $this->error(__('Row :row: ":value" is not a date. Check the date column and its format.', ['row' => $index + 1, 'value' => $cell('date')])),
                'description' => mb_substr($cell('description'), 0, 500) ?: null,
                'reference'   => mb_substr($cell('reference'), 0, 100) ?: null,
                'amount'      => $amount,
            ];
        }

        return $lines;
    }

    // ── Reading ───────────────────────────────────────────────────────────────

    /** @return array<int, string[]> */
    private function rows(UploadedFile $file): array
    {
        try {
            $rows = strtolower($file->getClientOriginalExtension()) === 'xlsx'
                ? $this->excelRows($file->getRealPath())
                : $this->csvRows($file->get());
        } catch (Throwable $e) {
            report($e);
            throw $this->error(__('The file could not be read. Save it as Excel (.xlsx) or CSV, then try again.'));
        }

        if (! $rows) {
            throw $this->error(__('The file is empty.'));
        }
        if (count($rows) > self::MAX_ROWS) {
            throw $this->error(__('The file has more than :max rows. Import a shorter period.', ['max' => self::MAX_ROWS]));
        }

        return $rows;
    }

    private function excelRows(string $path): array
    {
        $reader = IOFactory::createReader('Xlsx');
        $sheet  = $reader->load($path)->getActiveSheet();
        $rows   = [];

        foreach ($sheet->getRowIterator(1, min($sheet->getHighestDataRow(), self::MAX_ROWS + 1)) as $row) {
            $cells = [];
            foreach ($row->getCellIterator() as $cell) {
                if (count($cells) === self::MAX_COLUMNS) {
                    break;
                }
                $cells[] = $this->excelValue($cell);
            }
            $rows[] = $cells;
        }

        return $rows;
    }

    private function excelValue(Cell $cell): string
    {
        // The result Excel saved. Calculating a formula here could make the server open a web address.
        $value = $cell->isFormula() ? $cell->getOldCalculatedValue() : $cell->getValue();

        return match (true) {
            is_numeric($value) && Date::isDateTime($cell) => Date::excelToDateTimeObject($value)->format('Y-m-d'),
            // 0.1 + 0.2 is saved as 0.30000000000000004
            is_float($value) && floor($value) !== $value  => number_format($value, 2, '.', ''),
            default                                       => $this->text((string) $value),
        };
    }

    private function csvRows(string $content): array
    {
        $content = match (true) {
            str_starts_with($content, "\xFF\xFE")       => mb_convert_encoding(substr($content, 2), 'UTF-8', 'UTF-16LE'),
            str_starts_with($content, "\xFE\xFF")       => mb_convert_encoding(substr($content, 2), 'UTF-8', 'UTF-16BE'),
            str_starts_with($content, "\xEF\xBB\xBF")   => substr($content, 3),
            ! mb_check_encoding($content, 'UTF-8')       => iconv('CP1256', 'UTF-8//IGNORE', $content), // Arabic Excel
            default                                       => $content,
        };

        $sample     = substr($content, 0, 5000);
        $counts     = array_map(fn (string $separator) => substr_count($sample, $separator), [',' => ',', ';' => ';', "\t" => "\t", '|' => '|']);
        $separator  = array_search(max($counts), $counts, true);
        $stream     = fopen('php://temp', 'r+');
        $rows       = [];
        fwrite($stream, $content);
        rewind($stream);

        while (count($rows) <= self::MAX_ROWS && ($row = fgetcsv($stream, null, $separator, '"', '')) !== false) {
            $rows[] = array_map(fn ($value) => $this->text((string) $value), array_slice($row, 0, self::MAX_COLUMNS));
        }
        fclose($stream);

        return $rows;
    }

    /** One line, without the invisible direction marks that Arabic files are full of. */
    private function text(string $value): string
    {
        return trim(preg_replace(['/[\x{200B}-\x{200F}\x{202A}-\x{202E}\x{2066}-\x{2069}\x{FEFF}]/u', '/\s+/u'], ['', ' '], $value));
    }

    // ── Guessing ──────────────────────────────────────────────────────────────

    /** @return array<string, int> role => column index */
    private function guessColumns(array $row): array
    {
        $columns = [];

        foreach ($row as $index => $title) {
            $title = mb_strtolower($title);
            foreach (self::TITLES as $role => $words) {
                if ($title !== '' && mb_strlen($title) <= 40 && collect($words)->contains(fn (string $word) => str_contains($title, $word))) {
                    $columns[$role] ??= $index;
                    break;
                }
            }
        }

        if (isset($columns['money_in'], $columns['money_out'])) {
            unset($columns['amount']);
        } elseif (isset($columns['amount'])) {
            unset($columns['money_in'], $columns['money_out']);
        }

        return $columns;
    }

    /** The first order that reads every date. Days come first here, so that is what an unclear file gets. */
    private function guessDateOrder(array $rows, ?int $column): string
    {
        $dates = $column === null ? [] : array_filter(
            array_map(fn (array $row) => $row[$column] ?? '', $rows),
            fn (string $value) => preg_match('/\p{Nd}/u', $value) === 1,
        );

        foreach ($dates ? self::DATE_ORDERS : [] as $order) {
            if (! array_filter($dates, fn (string $value) => $this->date($value, $order) === null)) {
                return $order;
            }
        }

        return 'dmy';
    }

    // ── Values ────────────────────────────────────────────────────────────────

    private function date(string $value, string $order): ?string
    {
        $value = $this->digits($value);

        // Year first can only mean one thing, whatever the order is.
        if (preg_match('/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})(?!\d)/', $value, $m)) {
            return $this->validDate((int) $m[1], (int) $m[2], (int) $m[3]);
        }
        if (preg_match('/^(\d{4})(\d{2})(\d{2})$/', $value, $m)) {
            return $this->validDate((int) $m[1], (int) $m[2], (int) $m[3]);
        }
        if (preg_match('/^(\d{1,2})[-\/. ](\d{1,2})[-\/. ](\d{4}|\d{2})(?!\d)/', $value, $m)) {
            [$first, $second, $third] = [(int) $m[1], (int) $m[2], (int) $m[3]];
            $century = fn (int $year) => $year < 100 ? $year + 2000 : $year;

            return match ($order) {
                'dmy' => $this->validDate($century($third), $second, $first),
                'mdy' => $this->validDate($century($third), $first, $second),
                'ymd' => $third < 100 ? $this->validDate($century($first), $second, $third) : null,
            };
        }
        // 05 Mar 2026, 05-Mar-26
        if (preg_match('/^(\d{1,2})[-\/. ]([a-z]{3,9})[-\/., ]+(\d{4}|\d{2})(?!\d)/i', $value, $m)) {
            $month = array_search(strtolower(substr($m[2], 0, 3)), ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], true);

            return $month === false ? null : $this->validDate((int) $m[3] < 100 ? (int) $m[3] + 2000 : (int) $m[3], $month + 1, (int) $m[1]);
        }

        return null;
    }

    private function validDate(int $year, int $month, int $day): ?string
    {
        return checkdate($month, $day, $year) ? Carbon::create($year, $month, $day)->toDateString() : null;
    }

    /** "1,234.50", "1.234,50", "(50.00)", "50.00-", "EGP 50" and "50.00 DR" to cents, without using floats. */
    private function cents(string $value, int $row): int
    {
        $text = str_replace(['٫', '٬', '−', '–'], ['.', ',', '-', '-'], $this->digits($value));

        if (! preg_match('/\d/', $text)) {
            return 0;
        }

        $negative = preg_match('/^\s*\(.*\)\s*$|-\s*\d|\d\s*-|\bdr\b|\d\s*dr\b|مدين/iu', $text) === 1;
        preg_match_all('/\d[\d.,\s\']*/', $text, $found);
        $number = rtrim(str_replace([' ', "'", "\u{A0}"], '', $found[0][0]), '.,');

        [$whole, $decimals] = preg_match('/^(.*)([.,])(\d+)$/', $number, $m) && $this->isDecimal($m[1], $m[2], $m[3])
            ? [$m[1], $m[3]]
            : [$number, ''];
        $whole = preg_replace('/\D/', '', $whole);

        if (count($found[0]) > 1 || strlen($whole) > 13) {
            throw $this->error(__('Row :row: ":value" is not an amount. Check the amount columns.', ['row' => $row + 1, 'value' => $value]));
        }

        // Three decimals ("10.005") are rounded to cents.
        $decimals = str_pad(substr($decimals, 0, 3), 3, '0');
        $cents    = (int) $whole * 100 + intdiv((int) $decimals + 5, 10);

        return $negative ? -$cents : $cents;
    }

    private function isDecimal(string $before, string $separator, string $digits): bool
    {
        // "1,234" and "1.234.567" are thousands; "1,234.500" and "1.234,500" have three decimals.
        return strlen($digits) !== 3
            || (! str_contains($before, $separator) && ($separator === '.' || str_contains($before, '.')));
    }

    /** Arabic digits to 0-9. */
    private function digits(string $value): string
    {
        return trim(str_replace(
            ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩', '۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'],
            [...range(0, 9), ...range(0, 9)],
            $value,
        ));
    }

    private function error(string $message): ValidationException
    {
        return ValidationException::withMessages(['file' => $message]);
    }
}
