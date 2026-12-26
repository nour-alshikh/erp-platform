<?php

namespace App\Modules\Accounting\Services;

use App\Base\BaseService;
use App\Helpers\BuiltinText;
use App\Helpers\MoneyHelper;
use App\Modules\Accounting\Models\Account;
use App\Modules\Accounting\Models\ReturnNote;
use App\Modules\Accounting\Models\Voucher;
use App\Modules\Accounting\Repositories\Interfaces\AccountRepositoryInterface;
use App\Modules\Accounting\Repositories\Interfaces\BankRepositoryInterface;
use App\Modules\Accounting\Repositories\Interfaces\VoucherRepositoryInterface;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Every amount that enters (receipt) or leaves (payment) cash or bank.
 *
 * A voucher with a customer or vendor settles the documents it is allocated to, and
 * whatever is left over is held as an advance. A voucher without a party is posted
 * against a counter account chosen by the user (rent, capital, loan...).
 *
 * `amount` and the allocations are in the voucher's currency, which is also the currency of the documents it
 * pays. Entries and party balances use the company's currency (`base_...`): cash at the rate of the voucher and
 * each document at its own rate, with the difference as an exchange gain or loss.
 */
class VoucherService extends BaseService
{
    /** voucher type and account codes for each party type */
    private const PARTIES = [
        'customer' => ['voucher' => 'receipt', 'settles' => '1020', 'advance' => '2020'],
        'vendor'   => ['voucher' => 'payment', 'settles' => '2010', 'advance' => '1040'],
        'employee' => ['voucher' => 'payment', 'settles' => null,   'advance' => '1050'],
    ];

    /** Accounts that must always match other records, so a free voucher cannot post to them. */
    private const CONTROL_CODES = ['1020', '1030', '1040', '1050', '2010', '2020'];

    private const ASSET_CODES = ['1110', '1120'];

    public function __construct(
        private readonly VoucherRepositoryInterface $vouchers,
        private readonly AccountRepositoryInterface $accounts,
        private readonly AccountingService $accounting,
        private readonly BankRepositoryInterface $bank,
        private readonly CurrencyService $currencies,
    ) {}

    public function list(array $filters): LengthAwarePaginator
    {
        return $this->vouchers->list($filters);
    }

    public function get(int $id): Voucher
    {
        return $this->vouchers->findOrFail($id);
    }

    public function parties(string $type): Collection
    {
        return $this->vouchers->parties($type);
    }

    public function openDocuments(string $partyType, int $partyId): Collection
    {
        return $this->vouchers->openDocuments($partyType, $partyId);
    }

    public function create(array $data, int $companyId): Voucher
    {
        return DB::transaction(function () use ($data, $companyId) {
            // Takes the company lock first, so concurrent vouchers wait here.
            $number    = $this->vouchers->nextNumber($data['type'], $data['date'], $companyId);
            $partyType = $data['party_type'] ?? null;
            $party     = $partyType ? $this->findParty($data['type'], $partyType, $data['party_id']) : null;
            $cash      = $this->cashAccount($data, $companyId);
            $counter   = $party ? null : $this->counterAccount($data, $cash);
            $currency  = $this->currencies->resolve($data['currency'] ?? null, $data['exchange_rate'] ?? null, $companyId);
            $documents = $this->lockDocuments($partyType, $party, $data['allocations'] ?? [], $data['amount'], $currency['currency']);

            if ($partyType === 'employee' && $currency['currency']) {
                throw ValidationException::withMessages(['currency' => __('An employee advance is paid in the currency of the company.')]);
            }

            $base       = MoneyHelper::convert($data['amount'], $currency['exchange_rate']);
            $settled    = array_sum(array_column($documents, 'base'));
            $advance    = MoneyHelper::convert($data['amount'] - array_sum(array_column($documents, 'amount')), $currency['exchange_rate']);
            $difference = $party ? $base - $settled - $advance : 0;

            $voucher = $this->vouchers->create([
                'company_id'         => $companyId,
                'type'               => $data['type'],
                'number'             => $number,
                'date'               => $data['date'],
                'amount'             => $data['amount'],
                ...$currency,
                'base_amount'         => $base,
                'exchange_difference' => $difference,
                'method'             => $data['method'],
                'reference'          => $data['reference'] ?? null,
                'notes'              => $data['notes'] ?? null,
                'branch_id'          => $data['branch_id'] ?? null,
                'party_type'         => $partyType,
                'party_id'           => $party?->id,
                'cash_account_id'    => $cash->id,
                'counter_account_id' => $counter?->id,
                'status'             => 'posted',
            ]);

            $others = $party
                ? [
                    [self::PARTIES[$partyType]['settles'], $settled],
                    [self::PARTIES[$partyType]['advance'], $advance],
                ]
                : [[$counter, $base]];

            $entry = $this->post($voucher, $data['date'], $this->description($voucher, $party), [[$cash, $base]], $others, $difference);
            $this->vouchers->update($voucher, ['journal_entry_id' => $entry->id]);

            $this->applyTo($voucher, $documents);

            if ($party && $partyType !== 'employee') {
                $this->vouchers->changePartyBalance($party, -$voucher->party_amount);
            }

            return $this->vouchers->findOrFail($voucher->id);
        });
    }

    /**
     * Pays back the credit left on a return: a payment to the customer, or a receipt from the vendor.
     * The caller has locked the note and checked the amount.
     */
    public function refund(ReturnNote $note, array $data, int $companyId): Voucher
    {
        return DB::transaction(function () use ($note, $data, $companyId) {
            $type    = $note->party_type === 'customer' ? 'payment' : 'receipt';
            $number  = $this->vouchers->nextNumber($type, $data['date'], $companyId);
            $cash    = $this->cashAccount($data, $companyId);

            $currency   = $this->currencies->resolve($note->currency, $data['exchange_rate'] ?? null, $companyId);
            $base       = MoneyHelper::convert($data['amount'], $currency['exchange_rate']);
            $released   = MoneyHelper::release($data['amount'], $note->remaining, $note->remaining_base, $note->exchange_rate);
            $difference = $base - $released;

            $voucher = $this->vouchers->create([
                'company_id'      => $companyId,
                'type'            => $type,
                'number'          => $number,
                'date'            => $data['date'],
                'amount'          => $data['amount'],
                ...$currency,
                'base_amount'         => $base,
                'exchange_difference' => $difference,
                'method'          => $data['method'],
                'reference'       => $data['reference'] ?? null,
                'notes'           => $data['notes'] ?? null,
                'party_type'      => $note->party_type,
                'party_id'        => $note->party_id,
                'return_note_id'  => $note->id,
                'cash_account_id' => $cash->id,
                'status'          => 'posted',
            ]);

            $entry = $this->post(
                $voucher, $data['date'], "Refund for {$note->number} — {$note->party->name}",
                [[$cash, $base]], [[self::PARTIES[$note->party_type]['advance'], $released]], $difference,
            );
            $this->vouchers->update($voucher, ['journal_entry_id' => $entry->id]);
            $this->vouchers->changePartyBalance($note->party, $released);

            return $this->vouchers->findOrFail($voucher->id);
        });
    }

    /** Uses an advance to pay invoices or bills. The party's net balance only changes when their exchange rates differ. */
    public function allocate(int $id, array $data): Voucher
    {
        return DB::transaction(function () use ($id, $data) {
            $voucher = $this->lockPosted($id);

            if ($data['date'] < $voucher->date->toDateString()) {
                throw ValidationException::withMessages(['date' => __('The date cannot be before the voucher date.')]);
            }

            $party     = $voucher->party;
            $documents = $this->lockDocuments($voucher->party_type, $party, $data['allocations'], $voucher->unallocated, $voucher->currency);
            $documents = self::useAdvance($documents, $voucher->unallocated, $voucher->unallocated_base, $voucher->exchange_rate);
            $settled   = array_sum(array_column($documents, 'base'));
            $gap       = array_sum(array_column($documents, 'difference'));
            $codes     = self::PARTIES[$voucher->party_type];

            // The advance account takes the side cash had on the voucher itself.
            $entry = $this->post(
                $voucher, $data['date'], "Advance applied — {$voucher->number} — {$party->name}",
                [[$codes['advance'], $settled + $gap]], [[$codes['settles'], $settled]], $gap,
            );
            $this->applyTo($voucher, $documents, $entry->id);
            $this->vouchers->changePartyBalance($party, $gap);

            return $this->vouchers->findOrFail($voucher->id);
        });
    }

    /** Reverses the voucher's entries and reopens the documents it paid. Nothing is deleted. */
    public function cancel(int $id): Voucher
    {
        return DB::transaction(function () use ($id) {
            $voucher = $this->lockPosted($id);
            $date    = max(now()->toDateString(), $voucher->date->toDateString());

            if ($voucher->journal_entry_id && $this->bank->lockIsMatched($voucher->journal_entry_id)) {
                throw ValidationException::withMessages(['status' => __('This voucher is matched with a bank statement. Undo the match first.')]);
            }

            if ($voucher->party_type === 'employee' && $this->vouchers->lockEmployeeAdvance($voucher->party_id) < $voucher->amount) {
                throw ValidationException::withMessages(['status' => __('This advance was already taken from a salary, so it cannot be cancelled.')]);
            }

            foreach ($voucher->allocations as $allocation) {
                $document = $this->vouchers->lockDocument($voucher->party_type, $allocation->invoice_id ?? $allocation->vendor_bill_id);
                if ($document) {
                    $this->vouchers->changePaidAmount($document, -$allocation->amount, -$allocation->base_amount);
                }
            }

            if ($voucher->party && $voucher->party_type !== 'employee') {
                // A refund raised the balance; every other voucher lowered it.
                $this->vouchers->changePartyBalance($voucher->party, $voucher->return_note_id
                    ? -$voucher->party_amount
                    : $voucher->party_amount - (int) $voucher->allocations->sum('exchange_difference'));
            }

            foreach ($voucher->allocations->pluck('journal_entry_id')->filter()->unique() as $entryId) {
                $this->accounting->reverseEntry($entryId, $date);
            }
            $reversal = $voucher->journal_entry_id
                ? $this->accounting->reverseEntry($voucher->journal_entry_id, $date)
                : null;

            $this->vouchers->update($voucher, [
                'status'                  => 'cancelled',
                'cancelled_on'            => $date,
                'cancel_journal_entry_id' => $reversal?->id,
            ]);

            return $this->vouchers->findOrFail($voucher->id);
        });
    }

    // ── Checks ────────────────────────────────────────────────────────────────

    private function lockPosted(int $id): Voucher
    {
        $voucher = $this->vouchers->lock($id);

        if ($voucher->status !== 'posted') {
            throw ValidationException::withMessages(['status' => __('This voucher is cancelled.')]);
        }

        return $voucher;
    }

    private function findParty(string $voucherType, string $partyType, int $partyId): Model
    {
        if (self::PARTIES[$partyType]['voucher'] !== $voucherType) {
            throw ValidationException::withMessages(['party_type' => __("A {$voucherType} voucher cannot be made for a {$partyType}.")]);
        }

        return $this->vouchers->findParty($partyType, $partyId)
            ?? throw ValidationException::withMessages(['party_id' => __("The selected {$partyType} was not found.")]);
    }

    /** The chosen cash or bank account, or the usual one for the payment method. */
    public function cashAccount(array $data, int $companyId): Account
    {
        $account = empty($data['cash_account_id'])
            ? $this->systemAccount($data['method'] === 'cash' ? '1010' : '1015', $companyId)
            : $this->accounts->find($data['cash_account_id']);

        if (! $account || ! $account->is_cash || ! $account->is_active) {
            throw ValidationException::withMessages(['cash_account_id' => __('Choose an active cash or bank account.')]);
        }

        return $account;
    }

    private function counterAccount(array $data, Account $cash): Account
    {
        $account = $this->freeAccount($data['counter_account_id']);

        if ($account->id === $cash->id) {
            throw ValidationException::withMessages(['counter_account_id' => __('The account must be different from the cash or bank account.')]);
        }

        return $account;
    }

    /** An account the user may post to directly. */
    public function freeAccount(int $id): Account
    {
        $account = $this->accounts->find($id);

        $error = match (true) {
            ! $account || ! $account->is_active                        => __('Choose an active account.'),
            in_array($account->code, self::ASSET_CODES, true)          => __(':account is updated by the system. Use the fixed assets screen instead.', ['account' => BuiltinText::translate($account->name)]),
            in_array($account->code, self::CONTROL_CODES, true)        => __(':account is updated by the system. Choose the customer, vendor or employee instead.', ['account' => BuiltinText::translate($account->name)]),
            default                                                    => null,
        };

        if ($error) {
            throw ValidationException::withMessages(['counter_account_id' => $error]);
        }

        return $account;
    }

    private function systemAccount(string $code, int $companyId): Account
    {
        return $this->accounts->findByCode($code, $companyId)
            ?? throw ValidationException::withMessages(['account' => __('Account :code is missing from the chart of accounts.', ['code' => $code])]);
    }

    /**
     * Locks the documents being paid and checks each one.
     *
     * @param ?string $currency of the money used to pay them
     * @return array<int, array{document: Model, amount: int, base: int}> base: what it takes off the books
     */
    public function lockDocuments(?string $partyType, ?Model $party, array $allocations, int $available, ?string $currency): array
    {
        if (! $allocations) {
            return [];
        }

        if (! in_array($partyType, ['customer', 'vendor'], true)) {
            throw ValidationException::withMessages(['allocations' => __('Only customer and vendor vouchers can pay documents.')]);
        }

        if (array_sum(array_column($allocations, 'amount')) > $available) {
            throw ValidationException::withMessages(['allocations' => __('The amounts applied are more than the amount available.')]);
        }

        return array_map(function (array $allocation) use ($partyType, $party, $currency) {
            $document = $this->vouchers->lockDocument($partyType, $allocation['document_id']);

            if (! $document || $document->{$partyType.'_id'} !== $party->id) {
                throw ValidationException::withMessages(['allocations' => __("A selected document does not belong to this {$partyType}.")]);
            }

            $number = $document->invoice_number ?? $document->bill_number;

            if (! in_array($document->status, ['unpaid', 'partial'], true)) {
                throw ValidationException::withMessages(['allocations' => __(':number is not open for payment.', ['number' => $number])]);
            }
            if ($document->currency !== $currency) {
                throw ValidationException::withMessages(['allocations' => __(':number is in another currency. Pay each currency on its own.', ['number' => $number])]);
            }
            if ($allocation['amount'] > $document->balance_due) {
                throw ValidationException::withMessages(['allocations' => __('The amount for :number is more than its balance due.', ['number' => $number])]);
            }

            return ['document' => $document, 'amount' => $allocation['amount'], 'base' => $document->baseOf($allocation['amount'])];
        }, array_values($allocations));
    }

    /**
     * Adds to each document the `difference` between the advance or credit used on it, at its own exchange
     * rate, and what the document was worth in the books.
     */
    public static function useAdvance(array $documents, int $open, int $baseOpen, float|string $rate): array
    {
        return array_map(function (array $item) use (&$open, &$baseOpen, $rate) {
            $used      = MoneyHelper::release($item['amount'], $open, $baseOpen, $rate);
            $open     -= $item['amount'];
            $baseOpen -= $used;

            return $item + ['difference' => $used - $item['base']];
        }, $documents);
    }

    // ── Posting ───────────────────────────────────────────────────────────────

    private function applyTo(Voucher $voucher, array $documents, ?int $journalEntryId = null): void
    {
        foreach ($documents as $item) {
            ['document' => $document, 'amount' => $amount, 'base' => $base] = $item;
            $this->vouchers->addAllocation($voucher, $document, [
                'amount' => $amount, 'base_amount' => $base, 'exchange_difference' => $item['difference'] ?? 0,
            ], $journalEntryId);
            $this->vouchers->changePaidAmount($document, $amount, $base);
        }
    }

    /**
     * Posts an entry for the voucher. $cashSide is debited when an amount is received and
     * credited when it is paid; $otherSide is the opposite. Sides are [account or code, cents].
     * $difference is what is missing on the other side because exchange rates changed. It can be negative.
     */
    private function post(Voucher $voucher, string $date, string $description, array $cashSide, array $otherSide, int $difference = 0)
    {
        // Applying an advance moves it off the advance account, on the same sides as a receipt or payment.
        $received = $voucher->type === 'receipt';
        $lines    = [];

        if ($difference) {
            // More received, or less paid, than the books expected is a gain.
            $isGain = $received === ($difference > 0);
            $difference > 0
                ? $otherSide[] = [$isGain ? '4040' : '5040', $difference]
                : $cashSide[] = [$isGain ? '4040' : '5040', -$difference];
        }

        foreach ([[$cashSide, $received], [$otherSide, ! $received]] as [$side, $isDebit]) {
            foreach ($side as [$account, $amount]) {
                if ($amount > 0) {
                    $account = $account instanceof Account ? $account : $this->systemAccount($account, $voucher->company_id);
                    $lines[] = [
                        'account_id' => $account->id,
                        'debit'      => $isDebit ? $amount : 0,
                        'credit'     => $isDebit ? 0 : $amount,
                    ];
                }
            }
        }

        return $this->accounting->createPostedEntry([
            'date'        => $date,
            'reference'   => $voucher->number,
            'description' => $description,
            'type'        => 'payment',
            'source_type' => 'voucher',
            'source_id'   => $voucher->id,
            'branch_id'   => $voucher->branch_id,
            'lines'       => $lines,
        ], $voucher->company_id);
    }

    private function description(Voucher $voucher, ?Model $party): string
    {
        $title = $voucher->type === 'receipt' ? 'Receipt voucher' : 'Payment voucher';

        return implode(' — ', array_filter([$title, $party?->name, $voucher->notes]));
    }
}
