<?php

namespace App\Modules\Accounting\Services;

use App\Base\BaseService;
use App\Helpers\MoneyHelper;
use App\Modules\Accounting\Models\JournalEntry;
use App\Modules\Accounting\Repositories\Interfaces\AccountRepositoryInterface;
use App\Modules\Accounting\Repositories\Interfaces\JournalEntryRepositoryInterface;
use App\Modules\Settings\Repositories\Interfaces\BranchRepositoryInterface;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class AccountingService extends BaseService
{
    public function __construct(
        private readonly JournalEntryRepositoryInterface $entries,
        private readonly AccountRepositoryInterface $accounts,
        private readonly BranchRepositoryInterface $branches,
    ) {}

    public function list(array $filters = []): LengthAwarePaginator
    {
        return $this->entries->list($filters);
    }

    public function get(int $id): JournalEntry
    {
        return $this->entries->findOrFail($id);
    }

    /**
     * The lines belong to `branch_id`, or to the branch of `warehouse_id`. A line can have a branch of its own.
     */
    public function createEntry(array $data, int $companyId): JournalEntry
    {
        $this->assertBalanced($data['lines']);

        return DB::transaction(function () use ($data, $companyId) {
            $branchId = $data['branch_id']
                ?? (isset($data['warehouse_id']) ? $this->branches->ofWarehouse($data['warehouse_id']) : null);

            $entry = $this->entries->create([
                'company_id'  => $companyId,
                'date'        => $data['date'],
                'reference'   => $data['reference'] ?? null,
                'description' => $data['description'] ?? null,
                'type'        => $data['type'] ?? 'manual',
                'source_type' => $data['source_type'] ?? null,
                'source_id'   => $data['source_id'] ?? null,
                'status'      => 'draft',
            ]);

            foreach ($data['lines'] as $line) {
                $entry->lines()->create([
                    'company_id'  => $companyId,
                    'account_id'  => $line['account_id'],
                    'branch_id'   => array_key_exists('branch_id', $line) ? $line['branch_id'] : $branchId,
                    'debit'       => $line['debit'] ?? 0,
                    'credit'      => $line['credit'] ?? 0,
                    'description' => $line['description'] ?? null,
                ]);
            }

            return $entry->fresh(['lines.account', 'lines.branch']);
        });
    }

    public function updateEntry(int $id, array $data, int $companyId): JournalEntry
    {
        $entry = $this->entries->findOrFail($id);

        if ($entry->status === 'posted') {
            throw ValidationException::withMessages(['status' => __('Posted entries cannot be modified.')]);
        }

        $this->assertBalanced($data['lines']);

        return DB::transaction(function () use ($entry, $data, $companyId) {
            $this->entries->update($entry, [
                'date'        => $data['date'],
                'reference'   => $data['reference'] ?? null,
                'description' => $data['description'] ?? null,
            ]);

            $before   = $entry->activityLines();
            $branchId = array_key_exists('branch_id', $data) ? $data['branch_id'] : $entry->lines->first()?->branch_id;
            $entry->lines()->delete();

            foreach ($data['lines'] as $line) {
                $entry->lines()->create([
                    'company_id'  => $companyId,
                    'account_id'  => $line['account_id'],
                    'branch_id'   => array_key_exists('branch_id', $line) ? $line['branch_id'] : $branchId,
                    'debit'       => $line['debit'] ?? 0,
                    'credit'      => $line['credit'] ?? 0,
                    'description' => $line['description'] ?? null,
                ]);
            }

            $entry->logLineChanges($before);

            return $entry->fresh(['lines.account', 'lines.branch']);
        });
    }

    public function deleteEntry(int $id): void
    {
        $entry = $this->entries->findOrFail($id);

        if ($entry->status === 'posted') {
            throw ValidationException::withMessages(['status' => __('Posted entries cannot be deleted.')]);
        }

        $this->entries->delete($entry);
    }

    public function postEntry(int $id): JournalEntry
    {
        $entry = $this->entries->findOrFail($id);

        if ($entry->status === 'posted') {
            throw ValidationException::withMessages(['status' => __('Entry is already posted.')]);
        }

        return $this->entries->update($entry, ['status' => 'posted']);
    }

    public function createPostedEntry(array $data, int $companyId): JournalEntry
    {
        return DB::transaction(fn () => $this->postEntry($this->createEntry($data, $companyId)->id));
    }

    /**
     * Posts an entry written as account code => debit (+) or credit (−) cents. Zero amounts are left
     * out, and nothing is posted when they are all zero. An amount can be shared between branches, written as
     * branch id => cents, with 0 for what has no branch.
     */
    public function postAmounts(array $amounts, array $data, int $companyId): ?JournalEntry
    {
        $lines = [];

        foreach ($amounts as $code => $amount) {
            $shares = array_filter(is_array($amount) ? $amount : [$amount]);
            if (! $shares) {
                continue;
            }
            $account = $this->accounts->findByCode((string) $code, $companyId)
                ?? throw ValidationException::withMessages(['account' => __('Account :code is missing from the chart of accounts.', ['code' => $code])]);

            foreach ($shares as $branchId => $share) {
                $lines[] = ['account_id' => $account->id, 'debit' => max($share, 0), 'credit' => max(-$share, 0)]
                    + (is_array($amount) ? ['branch_id' => $branchId ?: null] : []);
            }
        }

        return $lines ? $this->createPostedEntry($data + ['lines' => $lines], $companyId) : null;
    }

    /**
     * The line for an exchange difference, ready for postAmounts: a loss when $debit is above zero, a gain
     * when it is below.
     */
    public static function exchangeLine(int $debit): array
    {
        return [$debit > 0 ? '5040' : '4040' => $debit];
    }

    /** Reverses every entry a document posted. */
    public function reverseSource(string $sourceType, int $sourceId, string $date): void
    {
        foreach ($this->entries->postedForSource($sourceType, $sourceId) as $entry) {
            if ($entry->total_debit > 0) {
                $this->reverseEntry($entry->id, $date);
            }
        }
    }

    /** Posts the opposite of a posted entry. The original stays as it is. */
    public function reverseEntry(int $id, string $date): JournalEntry
    {
        $entry = $this->entries->findOrFail($id);

        return $this->createPostedEntry([
            'date'        => $date,
            'reference'   => $entry->reference,
            'description' => "Reversal — {$entry->description}",
            'type'        => $entry->type,
            'source_type' => $entry->source_type,
            'source_id'   => $entry->source_id,
            'lines'       => $entry->lines->map(fn ($line) => [
                'account_id'  => $line->account_id,
                'branch_id'   => $line->branch_id,
                'debit'       => $line->credit,
                'credit'      => $line->debit,
                'description' => $line->description,
            ])->all(),
        ], $entry->company_id);
    }

    private function assertBalanced(array $lines): void
    {
        $totalDebit  = array_sum(array_column($lines, 'debit'));
        $totalCredit = array_sum(array_column($lines, 'credit'));

        if ($totalDebit === 0 && $totalCredit === 0) {
            throw ValidationException::withMessages([
                'lines' => __('Journal entry must have at least one non-zero amount.'),
            ]);
        }

        if ($totalDebit !== $totalCredit) {
            throw ValidationException::withMessages([
                'lines' => __('The entry is not balanced: debits are :debit and credits are :credit.', ['debit' => MoneyHelper::format($totalDebit), 'credit' => MoneyHelper::format($totalCredit)]),
            ]);
        }
    }
}
