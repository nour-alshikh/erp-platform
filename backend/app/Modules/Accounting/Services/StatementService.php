<?php

namespace App\Modules\Accounting\Services;

use App\Helpers\BuiltinText;
use App\Base\BaseService;
use App\Modules\Accounting\Repositories\Interfaces\AccountRepositoryInterface;
use App\Modules\Accounting\Repositories\Interfaces\JournalEntryRepositoryInterface;
use App\Modules\Accounting\Repositories\Interfaces\VoucherRepositoryInterface;
use App\Modules\Settings\Repositories\Interfaces\CompanyRepositoryInterface;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Collection;

/** Account ledger and customer / vendor statements: opening balance, movements, closing balance. */
class StatementService extends BaseService
{
    public function __construct(
        private readonly AccountRepositoryInterface $accounts,
        private readonly JournalEntryRepositoryInterface $entries,
        private readonly VoucherRepositoryInterface $vouchers,
        private readonly CompanyRepositoryInterface $companies,
    ) {}

    /** Balances are debit − credit, the same as the trial balance. */
    public function ledger(int $accountId, ?string $from, ?string $to): array
    {
        $account     = $this->accounts->findOrFail($accountId);
        [$from, $to] = $this->period($from, $to, $account->company_id);

        return [
            'account' => ['name' => BuiltinText::translate($account->name)] + $account->only(['id', 'code', 'name', 'type']),
        ] + $this->build(
            $from, $to, 1,
            $this->entries->accountBalanceBefore($accountId, $from),
            $this->entries->accountLines($accountId, $from, $to),
        );
    }

    /** A positive balance is what the customer owes us, or what we owe the vendor. */
    public function party(string $type, int $partyId, ?string $from, ?string $to): array
    {
        $party       = $this->vouchers->findParty($type, $partyId) ?? throw new ModelNotFoundException();
        [$from, $to] = $this->period($from, $to, $party->company_id);
        $sign        = $type === 'customer' ? 1 : -1;

        return [
            'party' => ['id' => $party->id, 'type' => $type, 'name' => $party->name],
        ] + $this->build(
            $from, $to, $sign,
            $sign * $this->vouchers->partyBalanceBefore($type, $partyId, $from),
            $this->vouchers->partyMovements($type, $partyId, $from, $to),
        );
    }

    /** Defaults to this financial year up to today. */
    private function period(?string $from, ?string $to, int $companyId): array
    {
        $to ??= now()->toDateString();

        return [$from ?? $this->companies->findOrFail($companyId)->fiscalYearStart($to), $to];
    }

    private function build(string $from, string $to, int $sign, int $opening, Collection $rows): array
    {
        $balance = $opening;

        $rows = $rows->map(function ($row) use (&$balance, $sign) {
            $row = (array) $row;
            unset($row['position']);
            $row['debit']  = (int) $row['debit'];
            $row['credit'] = (int) $row['credit'];
            if (isset($row['description'])) {
                $row['description'] = BuiltinText::translate($row['description']);
            }
            $balance      += $sign * ($row['debit'] - $row['credit']);

            return $row + ['balance' => $balance];
        });

        return [
            'from_date'       => $from,
            'to_date'         => $to,
            'opening_balance' => $opening,
            'rows'            => $rows->values(),
            'total_debit'     => $rows->sum('debit'),
            'total_credit'    => $rows->sum('credit'),
            'closing_balance' => $balance,
        ];
    }
}
