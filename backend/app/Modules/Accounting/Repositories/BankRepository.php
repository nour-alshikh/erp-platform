<?php

namespace App\Modules\Accounting\Repositories;

use App\Models\Company;
use App\Modules\Accounting\Models\Account;
use App\Modules\Accounting\Models\BankAccount;
use App\Modules\Accounting\Models\BankMatch;
use App\Modules\Accounting\Models\BankStatement;
use App\Modules\Accounting\Models\BankStatementLine;
use App\Modules\Accounting\Models\JournalLine;
use App\Modules\Accounting\Models\Voucher;
use App\Modules\Accounting\Repositories\Interfaces\BankRepositoryInterface;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

class BankRepository implements BankRepositoryInterface
{
    // ── Accounts ──────────────────────────────────────────────────────────────

    /** Each with its book balance, its last statement and how many bank lines are waiting. */
    public function accounts(): Collection
    {
        $accounts = BankAccount::with('account')->get();
        $balances = $this->bookLines()->whereIn('journal_lines.account_id', $accounts->pluck('account_id'))
            ->groupBy('journal_lines.account_id')
            ->selectRaw('journal_lines.account_id, SUM(debit) - SUM(credit) as balance')
            ->pluck('balance', 'account_id');
        $waiting  = BankStatementLine::query()->whereNull('bank_match_id')
            ->join('bank_statements', 'bank_statements.id', '=', 'bank_statement_lines.bank_statement_id')
            ->groupBy('bank_statements.bank_account_id')
            ->selectRaw('bank_statements.bank_account_id, COUNT(*) as lines_count')
            ->pluck('lines_count', 'bank_account_id');
        $statements = BankStatement::query()->orderBy('to_date')->get()->groupBy('bank_account_id');

        return $accounts->each(function (BankAccount $account) use ($balances, $waiting, $statements) {
            $own = $statements->get($account->id, collect());
            $account->setAttribute('balance', (int) ($balances[$account->account_id] ?? 0));
            $account->setAttribute('unmatched_lines', (int) ($waiting[$account->id] ?? 0));
            $account->setAttribute('last_statement', $own->last());
            $account->setAttribute('reconciled_to', $own->where('status', 'closed')->last()?->to_date);
        })->sortBy('account.code', SORT_NATURAL)->values();
    }

    public function findAccount(int $id): BankAccount
    {
        return BankAccount::with('account')->findOrFail($id);
    }

    /** Every change to the statements of an account waits here for the one before it. */
    public function lockAccount(int $id): BankAccount
    {
        return BankAccount::with('account')->lockForUpdate()->findOrFail($id);
    }

    public function createAccount(array $data): BankAccount
    {
        return BankAccount::create($data)->load('account');
    }

    public function updateAccount(BankAccount $account, array $data): BankAccount
    {
        $account->update($data);

        return $account;
    }

    /** 1015-2, 1015-3...: the usual bank account is 1015. Call inside a transaction. */
    public function lockNextCode(int $companyId): string
    {
        $this->lockCompany($companyId);

        $last = Account::withTrashed()->where('company_id', $companyId)->where('code', 'like', '1015-%')->pluck('code')
            ->map(fn (string $code) => (int) substr($code, 5))->max();

        return '1015-'.(max((int) $last, 1) + 1);
    }

    public function lockCompany(int $companyId): void
    {
        Company::whereKey($companyId)->lockForUpdate()->first();
    }

    public function isLinked(Account $account): bool
    {
        return BankAccount::withTrashed()->where('account_id', $account->id)->exists();
    }

    // ── Statements ────────────────────────────────────────────────────────────

    public function statements(int $bankAccountId): Collection
    {
        return BankStatement::where('bank_account_id', $bankAccountId)
            ->withCount(['lines', 'lines as unmatched_count' => fn (Builder $q) => $q->whereNull('bank_match_id')])
            ->orderByDesc('to_date')->get();
    }

    public function findStatement(int $id): BankStatement
    {
        return BankStatement::with('bankAccount.account')->findOrFail($id);
    }

    public function lockStatement(int $id): BankStatement
    {
        return BankStatement::lockForUpdate()->findOrFail($id);
    }

    public function lastStatement(int $bankAccountId): ?BankStatement
    {
        return BankStatement::where('bank_account_id', $bankAccountId)->orderByDesc('to_date')->first();
    }

    public function createStatement(array $data, array $lines): BankStatement
    {
        $statement = BankStatement::create($data);
        $now       = now();

        foreach (array_chunk($lines, 500) as $chunk) {
            BankStatementLine::insert(array_map(fn (array $line) => [
                'company_id'        => $statement->company_id,
                'bank_statement_id' => $statement->id,
                'date'              => $line['date'],
                'description'       => $line['description'],
                'reference'         => $line['reference'],
                'amount'            => $line['amount'],
                'is_opening'        => $line['is_opening'] ?? false,
                'created_at'        => $now,
                'updated_at'        => $now,
            ], $chunk));
        }

        return $statement;
    }

    public function updateStatement(BankStatement $statement, array $data): void
    {
        $statement->update($data);
    }

    public function deleteStatement(BankStatement $statement): void
    {
        JournalLine::whereIn('bank_match_id', $statement->matches()->select('id'))->update(['bank_match_id' => null]);
        $statement->lines()->delete();
        $statement->matches()->delete();
        $statement->delete();
    }

    public function statementLines(int $statementId): Collection
    {
        return BankStatementLine::where('bank_statement_id', $statementId)
            ->orderByDesc('is_opening')->orderBy('date')->orderBy('id')->get();
    }

    public function openStatementsBefore(BankStatement $statement): bool
    {
        return $this->siblings($statement)->where('status', 'open')->where('to_date', '<', $statement->to_date)->exists();
    }

    public function closedStatementsAfter(BankStatement $statement): bool
    {
        return $this->siblings($statement)->where('status', 'closed')->where('to_date', '>', $statement->to_date)->exists();
    }

    private function siblings(BankStatement $statement): Builder
    {
        return BankStatement::where('bank_account_id', $statement->bank_account_id);
    }

    // ── Our books ─────────────────────────────────────────────────────────────

    public function bookBalance(int $accountId, string $date): int
    {
        return (int) $this->bookLines()->where('journal_lines.account_id', $accountId)
            ->where('journal_entries.date', '<=', $date)
            ->selectRaw('COALESCE(SUM(debit), 0) - COALESCE(SUM(credit), 0) as balance')
            ->value('balance');
    }

    public function matchedBookLines(BankStatement $statement): Collection
    {
        return $this->describedLines($statement)
            ->whereIn('journal_lines.bank_match_id', $statement->matches()->select('id'))->get();
    }

    /** In our books by the end of the statement, but on no statement up to this one. */
    public function outstandingBookLines(BankStatement $statement): Collection
    {
        $later = BankMatch::query()->select('id')
            ->whereIn('bank_statement_id', $this->siblings($statement)->where('to_date', '>', $statement->to_date)->select('id'));

        return $this->describedLines($statement)
            ->where('journal_entries.date', '<=', $statement->to_date->toDateString())
            ->where(fn ($q) => $q->whereNull('journal_lines.bank_match_id')->orWhereIn('journal_lines.bank_match_id', $later))
            ->get();
    }

    /** What the bank recorded up to this statement and our books do not have. */
    public function unmatchedBankTotal(BankStatement $statement): int
    {
        return (int) BankStatementLine::whereNull('bank_match_id')
            ->whereIn('bank_statement_id', $this->siblings($statement)->where('to_date', '<=', $statement->to_date)->select('id'))
            ->sum('amount');
    }

    private function describedLines(BankStatement $statement): Builder
    {
        return $this->bookLines()
            ->leftJoin('vouchers', fn ($join) => $join->on('vouchers.id', '=', 'journal_entries.source_id')->where('journal_entries.source_type', 'voucher'))
            ->where('journal_lines.account_id', $statement->bankAccount->account_id)
            ->whereRaw('debit <> credit')
            ->orderBy('journal_entries.date')->orderBy('journal_lines.id')
            ->selectRaw('journal_lines.id, journal_lines.bank_match_id, journal_entries.id as entry_id, journal_entries.date,
                journal_entries.reference, journal_entries.source_type, journal_entries.source_id,
                COALESCE(journal_lines.description, journal_entries.description) as description,
                vouchers.reference as voucher_reference, vouchers.status as voucher_status,
                CAST(debit AS SIGNED) - CAST(credit AS SIGNED) as amount');
    }

    /** Lines of posted entries. */
    private function bookLines(): Builder
    {
        return JournalLine::query()
            ->join('journal_entries', 'journal_entries.id', '=', 'journal_lines.journal_entry_id')
            ->where('journal_entries.status', 'posted')
            ->whereNull('journal_entries.deleted_at');
    }

    // ── Matches ───────────────────────────────────────────────────────────────

    public function createMatch(BankStatement $statement, array $bankLineIds, array $bookLineIds, bool $isAuto): BankMatch
    {
        $match = BankMatch::create(['company_id' => $statement->company_id, 'bank_statement_id' => $statement->id, 'is_auto' => $isAuto]);

        BankStatementLine::whereIn('id', $bankLineIds)->update(['bank_match_id' => $match->id]);
        JournalLine::whereIn('id', $bookLineIds)->update(['bank_match_id' => $match->id]);

        return $match;
    }

    public function findMatch(int $id): BankMatch
    {
        return BankMatch::findOrFail($id);
    }

    public function deleteMatch(BankMatch $match): void
    {
        BankStatementLine::where('bank_match_id', $match->id)->update(['bank_match_id' => null]);
        JournalLine::where('bank_match_id', $match->id)->update(['bank_match_id' => null]);
        $match->delete();
    }

    /** The line an entry wrote on the bank account. */
    public function bankLineOfEntry(int $entryId, int $accountId): int
    {
        return JournalLine::where('journal_entry_id', $entryId)->where('account_id', $accountId)->firstOrFail()->id;
    }

    /** Is the money of this voucher matched with a bank statement? The lines stay locked until the transaction ends. */
    public function lockIsMatched(Voucher $voucher): bool
    {
        return JournalLine::where('journal_entry_id', $voucher->journal_entry_id)->lockForUpdate()->get()
            ->contains(fn (JournalLine $line) => $line->bank_match_id !== null);
    }
}
