<?php

namespace App\Modules\Accounting\Repositories;


use Illuminate\Database\Eloquent\Model;
use App\Base\BaseRepository;
use App\Modules\Accounting\Models\JournalEntry;
use App\Modules\Accounting\Repositories\Interfaces\JournalEntryRepositoryInterface;
use Illuminate\Pagination\LengthAwarePaginator;

class JournalEntryRepository extends BaseRepository implements JournalEntryRepositoryInterface
{
    public function __construct(JournalEntry $model)
    {
        parent::__construct($model);
    }

    public function paginate(int $perPage = 15): LengthAwarePaginator
    {
        return $this->model->with('lines.account')->orderByDesc('date')->paginate($perPage);
    }

    public function filter(array $filters, int $perPage = 15): LengthAwarePaginator
    {
        $q = $this->model->with('lines.account')->orderByDesc('date');

        if (! empty($filters['date_from'])) {
            $q->where('date', '>=', $filters['date_from']);
        }
        if (! empty($filters['date_to'])) {
            $q->where('date', '<=', $filters['date_to']);
        }
        if (! empty($filters['type'])) {
            $q->where('type', $filters['type']);
        }
        if (! empty($filters['status'])) {
            $q->where('status', $filters['status']);
        }

        return $q->paginate($perPage);
    }

    public function findOrFail(int $id): JournalEntry
    {
        return $this->model->with('lines.account')->findOrFail($id);
    }

    public function create(array $data): JournalEntry
    {
        return $this->model->create($data);
    }

    public function update(Model $entry, array $data): JournalEntry
    {
        $entry->update($data);
        return $entry->fresh('lines.account');
    }

    public function delete(Model $entry): bool
    {
        return $entry->delete();
    }
}
