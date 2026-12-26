<?php

namespace App\Base;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Pagination\LengthAwarePaginator;

abstract class BaseRepository
{
    // ── How a list is searched. Each repository sets what it needs. ───────────

    /** Relations loaded with every row. */
    protected const WITH = [];

    /** Columns the search box looks in: 'name', or 'customer.name' for a relation. */
    protected const SEARCH = [];

    /** Set to 'PO' when users know a record as PO-12: its number is the id. */
    protected const NUMBER_PREFIX = null;

    /** Columns that can be filtered. A value can hold several choices: status=sent,received */
    protected const FILTERS = [];

    /** The date (or date and time) column that date_from and date_to compare with. */
    protected const DATE = null;

    /** @var array<string, string> column => direction */
    protected const ORDER = ['id' => 'desc'];

    /**
     * What sort=name, or sort=-name for the other direction, can order by: a column, 'customer.name' for a relation,
     * or a name with the SQL that gives its value. Any other name is ignored.
     */
    protected const SORTS = [];

    private const PER_PAGE = 15;

    private const MAX_PER_PAGE = 100;

    public function __construct(protected Model $model) {}

    public function all(): Collection
    {
        return $this->model->all();
    }

    /** all=1 puts everything on one page, for dropdowns. */
    public function list(array $filters = []): LengthAwarePaginator
    {
        $filters = $this->clean($filters);
        $query   = $this->filtered($filters);

        if (! empty($filters['all'])) {
            return $query->paginate(max((clone $query)->count(), 1), page: 1);
        }

        $perPage = (int) ($filters['per_page'] ?? self::PER_PAGE);

        return $query->paginate(min(max($perPage, 1), self::MAX_PER_PAGE), page: max((int) ($filters['page'] ?? 1), 1));
    }

    public function matching(array $filters, int $limit): Collection
    {
        return $this->filtered($this->clean($filters))->limit($limit)->get();
    }

    public function find(int $id): ?Model
    {
        return $this->model->find($id);
    }

    public function findOrFail(int $id): Model
    {
        return $this->model->findOrFail($id);
    }

    public function create(array $data): Model
    {
        return $this->model->create($data);
    }

    public function update(Model $model, array $data): Model
    {
        $model->update($data);
        return $model->fresh();
    }

    public function delete(Model $model): bool
    {
        return $model->delete();
    }

    /** Conditions that are not a plain column. */
    protected function applyFilters(Builder $query, array $filters): void
    {
    }

    /** More places to look for the search text; add them with orWhere. */
    protected function applySearch(Builder $query, string $like): void
    {
    }

    private function filtered(array $filters): Builder
    {
        $query = $this->model->newQuery()->with(static::WITH);

        foreach (array_intersect_key($filters, array_flip(static::FILTERS)) as $column => $value) {
            $query->whereIn($column, explode(',', $value));
        }
        if (static::DATE) {
            $query->when($filters['date_from'] ?? null, fn ($q, $date) => $q->where(static::DATE, '>=', $date))
                ->when($filters['date_to'] ?? null, fn ($q, $date) => $q->where(static::DATE, '<=', "{$date} 23:59:59"));
        }
        if (isset($filters['search'])) {
            $query->where(fn (Builder $q) => $this->search($q, trim($filters['search'])));
        }
        $this->applyFilters($query, $filters);
        if (isset($filters['sort'])) {
            $this->sort($query, $filters['sort']);
        }

        foreach (static::ORDER as $column => $direction) {
            $query->orderBy($column, $direction);
        }

        return $query;
    }

    /** Comes before ORDER, which then decides between equal rows. */
    private function sort(Builder $query, string $sort): void
    {
        $name      = ltrim($sort, '-');
        $direction = $name === $sort ? 'asc' : 'desc';

        if (isset(static::SORTS[$name]) && ! is_numeric($name)) {
            $query->reorder()->orderByRaw('('.static::SORTS[$name].") {$direction}");
        } elseif (in_array($name, array_filter(static::SORTS, 'is_int', ARRAY_FILTER_USE_KEY), true)) {
            $query->reorder()->orderBy($this->sortValue($query, $name), $direction);
        }
    }

    /** The column itself, or a subquery that reads it from the relation. */
    private function sortValue(Builder $query, string $path): string|Builder
    {
        if (! str_contains($path, '.')) {
            return $query->qualifyColumn($path);
        }

        [$name, $rest] = explode('.', $path, 2);
        $relation      = $query->getRelation($name);
        $related       = $relation->getRelated()->newQueryWithoutScopes();

        return $relation->getRelationExistenceQuery($related, $query, [])->select(['value' => $this->sortValue($related, $rest)])->limit(1);
    }

    private function search(Builder $query, string $text): void
    {
        $like = '%'.addcslashes($text, '\\%_').'%';

        foreach (static::SEARCH as $column) {
            [$relation, $field] = str_contains($column, '.')
                ? [substr($column, 0, strrpos($column, '.')), substr($column, strrpos($column, '.') + 1)]
                : [null, $column];

            $relation
                ? $query->orWhereHas($relation, fn ($q) => $q->where($field, 'like', $like))
                : $query->orWhere($field, 'like', $like);
        }
        if (static::NUMBER_PREFIX && preg_match('/^('.static::NUMBER_PREFIX.'-?|#)?(\d{1,9})$/i', $text, $match)) {
            $query->orWhere($this->model->getKeyName(), (int) $match[2]);
        }

        $this->applySearch($query, $like);
    }

    /** Empty values mean "not filtered", and only plain text is accepted. */
    private function clean(array $filters): array
    {
        return array_filter($filters, fn ($value) => is_scalar($value) && trim((string) $value) !== '');
    }
}
