<?php

namespace Tests\Concerns;

use App\Models\User;
use App\Modules\Accounting\Models\Account;
use App\Modules\Accounting\Models\JournalEntry;
use Laravel\Sanctum\Sanctum;

/** Signing in as a seeded user, and checking entries and balances by account code. */
trait ChecksAccounting
{
    protected function actAs(string $email): User
    {
        $user = User::where('email', $email)->firstOrFail();
        Sanctum::actingAs($user);

        return $user;
    }

    protected function account(string $code): int
    {
        return Account::where('code', $code)->firstOrFail()->id;
    }

    /** @param array<string, int> $expected account code => debit (+) or credit (−) */
    protected function assertEntry(int $entryId, array $expected): void
    {
        $entry  = JournalEntry::with('lines.account')->findOrFail($entryId);
        $actual = $entry->lines->mapWithKeys(fn ($l) => [$l->account->code => $l->debit - $l->credit])->all();

        ksort($expected);
        ksort($actual);
        $this->assertSame('posted', $entry->status);
        $this->assertSame($expected, $actual);
        $this->assertSame(0, array_sum($actual));
    }

    protected function balance(string $code): int
    {
        return $this->getJson("/api/accounting/ledger?account_id={$this->account($code)}&from=2000-01-01")->json('data.closing_balance');
    }
}
