<?php

namespace App\Modules\Accounting\Repositories;


use Illuminate\Database\Eloquent\Model;
use App\Base\BaseRepository;
use App\Modules\Accounting\Models\JournalEntry;
use App\Modules\Accounting\Repositories\Interfaces\JournalEntryRepositoryInterface;
use App\Modules\Accounting\Models\JournalLine;
use Illuminate\Database\Query\Builder;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Collection;

class JournalEntryRepository extends BaseRepository implements JournalEntryRepositoryInterface
{
    public function __construct(JournalEntry $model)
    {
        parent::__construct($model);
    }

    public function paginate(int $perPage = 15): LengthAwarePaginator
    {
        return $this->model->with('lines.account')->orderByDesc('date')->orderByDesc('id')->paginate($perPage);
    }

    public function filter(array $filters, int $perPage = 15): LengthAwarePaginator
    {
        $q = $this->model->with('lines.account')->orderByDesc('date')->orderByDesc('id');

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

    public function postedForSource(string $sourceType, int $sourceId): Collection
    {
        return $this->model->with('lines')
            ->where('source_type', $sourceType)->where('source_id', $sourceId)->where('status', 'posted')
            ->orderBy('id')->get();
    }

    // ── Ledger ────────────────────────────────────────────────────────────────

    public function accountBalanceBefore(int $accountId, string $date): int
    {
        return (int) $this->postedLines($accountId)
            ->where('journal_entries.date', '<', $date)
            ->selectRaw('COALESCE(SUM(debit), 0) - COALESCE(SUM(credit), 0) as balance')
            ->value('balance');
    }

    public function accountLines(int $accountId, string $from, string $to): Collection
    {
        return $this->postedLines($accountId)
            ->whereBetween('journal_entries.date', [$from, $to])
            ->orderBy('journal_entries.date')->orderBy('journal_entries.id')->orderBy('journal_lines.id')
            ->selectRaw('journal_entries.id as entry_id, journal_entries.date, journal_entries.reference,
                COALESCE(journal_lines.description, journal_entries.description) as description, debit, credit')
            ->get();
    }

    private function postedLines(int $accountId): Builder
    {
        return JournalLine::query()
            ->join('journal_entries', 'journal_entries.id', '=', 'journal_lines.journal_entry_id')
            ->where('journal_lines.account_id', $accountId)
            ->where('journal_entries.status', 'posted')
            ->whereNull('journal_entries.deleted_at')
            ->toBase();
    }
}
