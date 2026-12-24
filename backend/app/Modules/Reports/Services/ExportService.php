<?php

namespace App\Modules\Reports\Services;

use App\Base\BaseService;
use App\Modules\Reports\Exports\Column;
use App\Modules\Reports\Exports\ExportTable;
use App\Modules\Reports\Exports\TableExport;
use Illuminate\Validation\ValidationException;

class ExportService extends BaseService
{
    /** A bigger file would need too much memory, and a cut one would look complete. */
    public const MAX_ROWS = 10000;

    public function __construct(private readonly ExportCatalog $catalog) {}

    public function find(string $name): ?ExportTable
    {
        return $this->catalog->find($name);
    }

    public function build(ExportTable $table, array $filters, bool $csv): TableExport
    {
        $rows = [];
        foreach (($table->rows)($filters, self::MAX_ROWS + 1) as $row) {
            $rows[] = array_map(fn (Column $column) => $column->of($row), $table->columns);
        }

        if (count($rows) > self::MAX_ROWS) {
            throw ValidationException::withMessages(['export' => __(
                'There are more than :count rows. Choose a shorter period or more filters, then export again.', ['count' => number_format(self::MAX_ROWS)],
            )]);
        }

        return new TableExport($table->title, $table->columns, $rows, $csv);
    }
}
