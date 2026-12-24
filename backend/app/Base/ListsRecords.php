<?php

namespace App\Base;

use Illuminate\Database\Eloquent\Collection;
use Illuminate\Pagination\LengthAwarePaginator;

/** What every searchable list offers. BaseRepository implements it. */
interface ListsRecords
{
    /** One page. Filters come from the query string; the ones a list does not know are ignored. */
    public function list(array $filters = []): LengthAwarePaginator;

    /** The first $limit matches without pages, for exports. */
    public function matching(array $filters, int $limit): Collection;
}
