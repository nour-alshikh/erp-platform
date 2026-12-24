<?php

namespace App\Modules\Accounting\Services;

use App\Base\BaseService;
use App\Helpers\MoneyHelper;
use App\Modules\Accounting\Models\BankAccount;
use App\Modules\Accounting\Models\BankMatch;
use App\Modules\Accounting\Models\BankStatement;
use App\Modules\Accounting\Models\Voucher;
use App\Modules\Accounting\Repositories\Interfaces\AccountRepositoryInterface;
use App\Modules\Accounting\Repositories\Interfaces\BankRepositoryInterface;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Bank accounts, their imported statements, and matching each statement with our books.
 *
 * Matching posts nothing: it only marks which lines are the same money. A line that only the bank knows
 * (a charge, interest) gets a voucher first. Both sides of a match always have the same total, so the
 * lines left without a match are exactly the difference between the bank and our books.
 */
class BankService extends BaseService
{
    /** Days between our date and the date of the bank when nothing but the amount says they are the same. */
    private const DAYS_APART = 7;

    public function __construct(
        private readonly BankRepositoryInterface $bank,
        private readonly AccountRepositoryInterface $accounts,
        private readonly VoucherService $vouchers,
        private readonly BankFileReader $reader,
    ) {}

    // ── Accounts ──────────────────────────────────────────────────────────────

    public function accounts(): Collection
    {
        return $this->bank->accounts();
    }

    /** @return array{account: BankAccount, statements: Collection} */
    public function account(int $id): array
    {
        return [
            'account'    => $this->bank->accounts()->firstWhere('id', $id) ?? $this->bank->findAccount($id),
            'statements' => $this->bank->statements($id),
        ];
    }

    /** Uses the chosen cash account, or adds a new one to the chart of accounts. */
    public function createAccount(array $data, int $companyId): BankAccount
    {
        return DB::transaction(function () use ($data, $companyId) {
            $code    = $this->bank->lockNextCode($companyId);
            $account = empty($data['account_id'])
                ? $this->accounts->create([
                    'company_id' => $companyId,
                    'code'       => $code,
                    'name'       => $data['name'],
                    'type'       => 'asset',
                    'parent_id'  => $this->accounts->findByCode('1015', $companyId)?->parent_id,
                    'is_cash'    => true,
                    'is_active'  => true,
                ])
                : $this->accounts->find($data['account_id']);

            // 1010 is the cash drawer.
            if (! $account || ! $account->is_cash || $account->code === '1010' || $this->bank->isLinked($account)) {
                throw $this->error('account_id', __('Choose a cash or bank account that is not used by another bank account.'));
            }

            return $this->bank->createAccount(['company_id' => $companyId, 'account_id' => $account->id] + $this->details($data));
        });
    }

    public function updateAccount(int $id, array $data): BankAccount
    {
        return DB::transaction(function () use ($id, $data) {
            $account = $this->bank->findAccount($id);
            $this->accounts->update($account->account, ['name' => $data['name']]);
            $this->bank->updateAccount($account, $this->details($data));

            return $this->bank->findAccount($id);
        });
    }

    private function details(array $data): array
    {
        return array_intersect_key($data, array_flip(['bank_name', 'account_number', 'iban']));
    }

    // ── Statements ────────────────────────────────────────────────────────────

    public function preview(UploadedFile $file): array
    {
        return $this->reader->preview($file);
    }

    public function import(UploadedFile $file, array $data, int $companyId): BankStatement
    {
        $lines = $this->reader->lines($file, $data['header_row'], $data['columns'], $data['date_order']);

        if (! $lines) {
            throw $this->error('file', __('No movements were found in the file. Check the columns you chose.'));
        }

        return DB::transaction(function () use ($file, $data, $lines, $companyId) {
            $account = $this->bank->lockAccount($data['bank_account_id']);
            $last    = $this->bank->lastStatement($account->id);
            $opening = $last ? $last->closing_balance : ($data['opening_balance'] ?? 0);
            $from    = $last ? $last->to_date->addDay()->toDateString() : ($data['from_date'] ?? min(array_column($lines, 'date')));

            $this->assertInPeriod($lines, $from, $data['to_date']);

            $closing = $opening + array_sum(array_column($lines, 'amount'));
            if ($closing !== $data['closing_balance']) {
                throw $this->error('closing_balance', __('The movements lead to a closing balance of :calculated, not :entered. Check the balances, the columns, and that the file has every movement of the period.', [
                    'calculated' => MoneyHelper::format($closing), 'entered' => MoneyHelper::format($data['closing_balance']),
                ]));
            }

            if (! $last && $opening !== 0) {
                array_unshift($lines, [
                    'date' => $from, 'description' => null, 'reference' => null, 'amount' => $opening, 'is_opening' => true,
                ]);
            }

            $statement = $this->bank->createStatement([
                'company_id'      => $companyId,
                'bank_account_id' => $account->id,
                'from_date'       => $from,
                'to_date'         => $data['to_date'],
                'opening_balance' => $opening,
                'closing_balance' => $closing,
                'status'          => 'open',
                'file_name'       => mb_substr($file->getClientOriginalName(), 0, 255),
            ], $lines);

            $this->matchSure($statement->load('bankAccount'));

            return $statement;
        });
    }

    private function assertInPeriod(array $lines, string $from, string $to): void
    {
        $dates = array_column($lines, 'date');

        if ($to < $from || max($dates) > $to) {
            throw $this->error('to_date', __('The file has movements up to :date, after the end of the statement.', ['date' => max($dates)]));
        }
        if (min($dates) < $from) {
            throw $this->error('file', __('The file has movements on :date, before the start of the statement on :from. Remove them from the file.', ['date' => min($dates), 'from' => $from]));
        }
    }

    /** The statement with both sides and what explains the difference between them. */
    public function statement(int $id): array
    {
        $statement   = $this->bank->findStatement($id);
        $outstanding = $this->bank->outstandingBookLines($statement);

        return [
            'statement'         => $statement,
            'bank_lines'        => $this->bank->statementLines($id),
            'book_lines'        => $this->bank->matchedBookLines($statement)->concat($outstanding)->unique('id')->values(),
            // Lines a later statement has: they were outstanding at the end of this one, but nothing is left to do.
            'later_ids'         => $outstanding->whereNotNull('bank_match_id')->pluck('id')->all(),
            'book_balance'      => $this->bank->bookBalance($statement->bankAccount->account_id, $statement->to_date->toDateString()),
            'outstanding_in'    => (int) $outstanding->where('amount', '>', 0)->sum('amount'),
            'outstanding_out'   => (int) $outstanding->where('amount', '<', 0)->sum('amount'),
            'unmatched_bank'    => $this->bank->unmatchedBankTotal($statement),
            'is_last'           => $this->bank->lastStatement($statement->bank_account_id)->id === $statement->id,
        ];
    }

    /** Only the last one, because each statement starts where the one before it ended. */
    public function delete(int $id): void
    {
        DB::transaction(function () use ($id) {
            $statement = $this->lockOpen($id);

            if ($this->bank->lastStatement($statement->bank_account_id)->id !== $statement->id) {
                throw $this->error('status', __('Only the last statement of an account can be deleted.'));
            }

            $this->bank->deleteStatement($statement);
        });
    }

    public function close(int $id): void
    {
        DB::transaction(function () use ($id) {
            $statement = $this->lockOpen($id);

            if ($this->bank->openStatementsBefore($statement)) {
                throw $this->error('status', __('Close the statement before this one first.'));
            }
            if ($this->bank->statementLines($id)->whereNull('bank_match_id')->isNotEmpty()) {
                throw $this->error('status', __('Some lines of the bank have no match yet.'));
            }

            $this->bank->updateStatement($statement, ['status' => 'closed']);
        });
    }

    public function reopen(int $id): void
    {
        DB::transaction(function () use ($id) {
            $statement = $this->lock($id);

            if ($this->bank->closedStatementsAfter($statement)) {
                throw $this->error('status', __('Open the statement after this one first.'));
            }

            $this->bank->updateStatement($statement, ['status' => 'open']);
        });
    }

    // ── Matching ──────────────────────────────────────────────────────────────

    /** @return int how many matches were made */
    public function autoMatch(int $id): int
    {
        return DB::transaction(fn () => $this->matchSure($this->lockOpen($id)));
    }

    public function match(int $id, array $bankLineIds, array $bookLineIds): void
    {
        DB::transaction(function () use ($id, $bankLineIds, $bookLineIds) {
            $statement = $this->lockOpen($id);
            $bankLines = $this->bank->statementLines($id)->whereNull('bank_match_id')->whereIn('id', $bankLineIds);
            $bookLines = $this->bank->outstandingBookLines($statement)->whereNull('bank_match_id')->whereIn('id', $bookLineIds);

            if ($bankLines->count() !== count($bankLineIds) || $bookLines->count() !== count($bookLineIds)) {
                throw $this->error('lines', __('Some of the lines are already matched or are not part of this statement. Reload the page.'));
            }
            if ((int) $bankLines->sum('amount') !== (int) $bookLines->sum('amount')) {
                throw $this->error('lines', __('The two sides must have the same total. The bank has :bank and the books have :books.', [
                    'bank' => MoneyHelper::format((int) $bankLines->sum('amount')), 'books' => MoneyHelper::format((int) $bookLines->sum('amount')),
                ]));
            }

            $this->bank->createMatch($statement, $bankLineIds, $bookLineIds, false);
        });
    }

    public function unmatch(int $matchId): BankStatement
    {
        $statementId = $this->bank->findMatch($matchId)->bank_statement_id;

        return DB::transaction(function () use ($matchId, $statementId) {
            $statement = $this->lockOpen($statementId);
            // Read again: another user may have undone it while this one waited.
            $this->bank->deleteMatch($this->bank->findMatch($matchId));

            return $statement;
        });
    }

    /** Records money that only the bank knows about, and matches it with the line. */
    public function createVoucher(int $id, array $data, int $companyId): Voucher
    {
        return DB::transaction(function () use ($id, $data, $companyId) {
            // The voucher number needs this lock, and it has to be taken before anything is read.
            $this->bank->lockCompany($companyId);
            $statement = $this->lockOpen($id);
            $line      = $this->bank->statementLines($id)->whereNull('bank_match_id')->firstWhere('id', $data['line_id']);

            if (! $line || $line->is_opening) {
                throw $this->error('line_id', __('Some of the lines are already matched or are not part of this statement. Reload the page.'));
            }

            $accountId = $statement->bankAccount->account_id;
            $voucher   = $this->vouchers->create([
                'type'               => $line->amount > 0 ? 'receipt' : 'payment',
                'date'               => $line->date->toDateString(),
                'amount'             => abs($line->amount),
                'method'             => 'bank',
                'cash_account_id'    => $accountId,
                'reference'          => $line->reference,
                'notes'              => ($data['notes'] ?? null) ?: $line->description,
                'party_type'         => $data['party_type'] ?? null,
                'party_id'           => $data['party_id'] ?? null,
                'counter_account_id' => $data['counter_account_id'] ?? null,
            ], $companyId);

            $this->bank->createMatch($statement, [$line->id], [$this->bank->bankLineOfEntry($voucher->journal_entry_id, $accountId)], false);

            return $voucher;
        });
    }

    /**
     * Matches only what leaves no doubt; the rest is left to the user:
     * the opening balance when it is all the books had before, cancelled vouchers with their reversal,
     * the same amount with the same number, and the same amount at the same time when only one line of each side has it.
     */
    private function matchSure(BankStatement $statement): int
    {
        $bankLines = $this->bank->statementLines($statement->id)->whereNull('bank_match_id')->keyBy('id');
        $bookLines = $this->bank->outstandingBookLines($statement)->whereNull('bank_match_id')->keyBy('id');
        $made      = 0;

        $match = function (Collection $bank, Collection $books) use ($statement, $bankLines, $bookLines, &$made) {
            $this->bank->createMatch($statement, $bank->pluck('id')->all(), $books->pluck('id')->all(), true);
            $bankLines->forget($bank->pluck('id')->all());
            $bookLines->forget($books->pluck('id')->all());
            $made++;
        };

        foreach ($bookLines->where('voucher_status', 'cancelled')->groupBy('source_id') as $lines) {
            if ($lines->count() === 2 && (int) $lines->sum('amount') === 0) {
                $match(collect(), $lines);
            }
        }

        if ($opening = $bankLines->firstWhere('is_opening', true)) {
            $before = $bookLines->filter(fn ($line) => $line->date < $statement->from_date->toDateString());
            // An opening entry is often dated on the first day itself.
            $opened = $bookLines->filter(fn ($line) => $line->source_type === 'opening_balance' && $line->date <= $statement->from_date->toDateString());

            foreach ([$before, $before->union($opened)] as $lines) {
                if ($lines->isNotEmpty() && (int) $lines->sum('amount') === $opening->amount) {
                    $match(collect([$opening]), $lines);
                    break;
                }
            }
            $bankLines->forget($opening->id);
        }

        // Pairs that name the same number first, so they are not in the way of the pairs that do not.
        foreach ([$this->sameNumber(...), $this->sameTime(...)] as $isSame) {
            $pairs = $bankLines->map(fn ($bank) => $bookLines->filter(fn ($book) => (int) $book->amount === $bank->amount && $isSame($bank, $book)));
            $uses  = $pairs->flatMap(fn (Collection $books) => $books->keys())->countBy();

            foreach ($pairs as $bankId => $books) {
                if ($books->count() === 1 && $uses[$books->keys()->first()] === 1) {
                    $match(collect([$bankLines[$bankId]]), $books->values());
                }
            }
        }

        return $made;
    }

    /** Does the bank mention the number of the voucher, or of its cheque or transfer? */
    private function sameNumber(object $bank, object $book): bool
    {
        $text = mb_strtolower("{$bank->reference} {$bank->description}");

        foreach ([$book->reference, $book->voucher_reference] as $number) {
            $number = mb_strtolower(ltrim((string) $number, '0'));

            // Short numbers can be found in anything.
            if (mb_strlen($number) >= 4 && preg_match('/(?<![\p{L}\p{N}])0*'.preg_quote($number, '/').'(?![\p{L}\p{N}])/u', $text)) {
                return true;
            }
        }

        return false;
    }

    private function sameTime(object $bank, object $book): bool
    {
        return abs($bank->date->diffInDays(Carbon::parse($book->date))) <= self::DAYS_APART;
    }

    // ── Checks ────────────────────────────────────────────────────────────────

    /** Only locking reads come first: any other would make this transaction see the records as they were before the wait. */
    private function lock(int $id): BankStatement
    {
        $this->bank->lockAccount($this->bank->lockStatement($id)->bank_account_id);

        return $this->bank->findStatement($id);
    }

    private function lockOpen(int $id): BankStatement
    {
        $statement = $this->lock($id);

        if ($statement->status !== 'open') {
            throw $this->error('status', __('This statement is closed. Open it again to change it.'));
        }

        return $statement;
    }

    private function error(string $field, string $message): ValidationException
    {
        return ValidationException::withMessages([$field => $message]);
    }
}
