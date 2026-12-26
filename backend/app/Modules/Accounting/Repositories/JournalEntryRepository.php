<?php

namespace App\Modules\Accounting\Repositories;

use Illuminate\Database\Eloquent\Model;
use App\Base\BaseRepository;
use App\Modules\Accounting\Models\JournalEntry;
use App\Modules\Accounting\Repositories\Interfaces\JournalEntryRepositoryInterface;
use App\Modules\Accounting\Models\JournalLine;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Collection;

class JournalEntryRepository extends BaseRepository implements JournalEntryRepositoryInterface
{
    protected const WITH = ['lines.account', 'lines.branch'];

    protected const SEARCH = ['reference', 'description'];

    protected const NUMBER_PREFIX = 'JE';

    protected const FILTERS = ['type', 'status'];

    protected const DATE = 'date';

    protected const ORDER = ['date' => 'desc', 'id' => 'desc'];

    protected const SORTS = [
        'date', 'reference', 'description', 'type', 'status',
        'total_debit' => 'select sum(debit) from journal_lines where journal_lines.journal_entry_id = journal_entries.id and journal_lines.deleted_at is null',
    ];

    public function __construct(JournalEntry $model)
    {
        parent::__construct($model);
    }

    public function findOrFail(int $id): JournalEntry
    {
        return $this->model->with(self::WITH)->findOrFail($id);
    }

    public function create(array $data): JournalEntry
    {
        return $this->model->create($data);
    }

    public function update(Model $entry, array $data): JournalEntry
    {
        $entry->update($data);
        return $entry->fresh(self::WITH);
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
