<?php

namespace App\Modules\Reports\Exports;

use Closure;

/** A list or report that can be exported: who may, its columns, and where its rows come from. */
final class ExportTable
{
    /**
     * @param string[] $permissions any of them is enough
     * @param Column[] $columns
     * @param Closure(array, int): iterable $rows gets the filters and the most rows wanted
     */
    public function __construct(
        public readonly string $title,
        public readonly array $permissions,
        public readonly array $columns,
        public readonly Closure $rows,
    ) {}
}
