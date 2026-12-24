<?php

namespace App\Modules\Accounting\Repositories\Interfaces;

use App\Modules\Accounting\Models\Account;
use App\Modules\Accounting\Models\BankAccount;
use App\Modules\Accounting\Models\BankMatch;
use App\Modules\Accounting\Models\BankStatement;
use App\Modules\Accounting\Models\Voucher;
use Illuminate\Support\Collection;

interface BankRepositoryInterface
{
    public function accounts(): Collection;

    public function findAccount(int $id): BankAccount;

    public function lockAccount(int $id): BankAccount;

    public function createAccount(array $data): BankAccount;

    public function updateAccount(BankAccount $account, array $data): BankAccount;

    public function lockNextCode(int $companyId): string;

    public function lockCompany(int $companyId): void;

    public function isLinked(Account $account): bool;

    public function statements(int $bankAccountId): Collection;

    public function findStatement(int $id): BankStatement;

    public function lockStatement(int $id): BankStatement;

    public function lastStatement(int $bankAccountId): ?BankStatement;

    public function createStatement(array $data, array $lines): BankStatement;

    public function updateStatement(BankStatement $statement, array $data): void;

    public function deleteStatement(BankStatement $statement): void;

    public function statementLines(int $statementId): Collection;

    public function openStatementsBefore(BankStatement $statement): bool;

    public function closedStatementsAfter(BankStatement $statement): bool;

    public function bookBalance(int $accountId, string $date): int;

    public function matchedBookLines(BankStatement $statement): Collection;

    public function outstandingBookLines(BankStatement $statement): Collection;

    public function unmatchedBankTotal(BankStatement $statement): int;

    public function createMatch(BankStatement $statement, array $bankLineIds, array $bookLineIds, bool $isAuto): BankMatch;

    public function findMatch(int $id): BankMatch;

    public function deleteMatch(BankMatch $match): void;

    public function bankLineOfEntry(int $entryId, int $accountId): int;

    public function lockIsMatched(Voucher $voucher): bool;
}
