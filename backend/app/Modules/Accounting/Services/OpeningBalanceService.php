<?php

namespace App\Modules\Accounting\Services;

use App\Base\BaseService;
use App\Helpers\BuiltinText;
use App\Models\Company;
use App\Modules\Accounting\Models\Account;
use App\Modules\Accounting\Repositories\Interfaces\AccountRepositoryInterface;
use App\Modules\Accounting\Repositories\Interfaces\OpeningBalanceRepositoryInterface;
use App\Modules\Accounting\Resources\AccountResource;
use App\Modules\Settings\Repositories\Interfaces\CompanyRepositoryInterface;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * What the company owned and owed on the day it started using the system. Saved once, as unpaid
 * invoices and bills, stock layers, and one entry whose difference goes to 3010 Owner Equity.
 */
class OpeningBalanceService extends BaseService
{
    private const EQUITY = '3010';

    /** Filled from the invoices, bills and stock, or updated only by vouchers and fixed assets; 3010 is the difference. */
    private const NOT_ENTERED = ['1020', '1030', '1040', '1050', '1110', '1120', '2010', '2020', self::EQUITY];

    public function __construct(
        private readonly OpeningBalanceRepositoryInterface $opening,
        private readonly AccountRepositoryInterface $accounts,
        private readonly CompanyRepositoryInterface $companies,
        private readonly AccountingService $accounting,
    ) {}

    public function status(int $companyId): Company
    {
        return $this->companies->findOrFail($companyId);
    }

    /** Everything the form lets the user choose from. */
    public function choices(): array
    {
        $accounts = $this->accounts->all();
        $headings = $accounts->pluck('parent_id')->filter()->flip();

        return [
            'accounts'   => AccountResource::collection($accounts->filter(fn (Account $a) => $a->is_active
                && ! isset($headings[$a->id]) && ! in_array($a->code, self::NOT_ENTERED, true))->values()),
            'customers'  => $this->opening->customers(),
            'vendors'    => $this->opening->vendors(),
            'products'   => $this->opening->products(),
            'warehouses' => $this->opening->warehouses(),
        ];
    }

    public function save(array $data, int $companyId): Company
    {
        return DB::transaction(function () use ($data, $companyId) {
            $company = $this->companies->lock($companyId);

            if ($company->opening_date) {
                throw ValidationException::withMessages(['date' => __('Opening balances were already saved.')]);
            }

            $date     = $data['date'];
            $invoices = $this->withNumbers($data['invoices'] ?? []);
            $bills    = $this->withNumbers($data['bills'] ?? []);
            $stock    = $data['stock'] ?? [];

            foreach ($invoices as $invoice) {
                $this->opening->addInvoice($companyId, $invoice);
            }
            foreach ($bills as $bill) {
                $this->opening->addBill($companyId, $bill);
            }
            foreach ($stock as $layer) {
                $this->opening->addStock($companyId, $date, $layer);
            }

            // account id => debit (+) or credit (−)
            $balances = $this->accountBalances($data['accounts'] ?? []) + [
                $this->systemAccount('1020', $companyId) => array_sum(array_column($invoices, 'amount')),
                $this->systemAccount('1030', $companyId) => array_sum(array_map(fn ($s) => $s['qty'] * $s['unit_cost'], $stock)),
                $this->systemAccount('2010', $companyId) => -array_sum(array_column($bills, 'amount')),
            ];
            $balances[$this->systemAccount(self::EQUITY, $companyId)] = -array_sum($balances);
            $balances = array_filter($balances);

            if (! $balances) {
                throw ValidationException::withMessages(['accounts' => __('Enter at least one balance.')]);
            }

            $entry = $this->accounting->createPostedEntry([
                'date'        => $date,
                'reference'   => 'OPENING',
                'description' => 'Opening balances',
                'source_type' => 'opening_balance',
                'source_id'   => $companyId,
                'lines'       => array_map(fn (int $accountId, int $balance) => [
                    'account_id' => $accountId,
                    'debit'      => max($balance, 0),
                    'credit'     => max(-$balance, 0),
                ], array_keys($balances), $balances),
            ], $companyId);

            return $this->companies->update($company, ['opening_date' => $date, 'opening_entry_id' => $entry->id]);
        });
    }

    /** @return array<int, int> */
    private function accountBalances(array $rows): array
    {
        $balances = [];

        foreach ($rows as $row) {
            $account = $this->accounts->findOrFail($row['account_id']);

            if (in_array($account->code, ['1110', '1120'], true)) {
                throw ValidationException::withMessages([
                    'accounts' => __(':account is updated by the system. Use the fixed assets screen instead.', ['account' => BuiltinText::translate($account->name)]),
                ]);
            }
            if (in_array($account->code, self::NOT_ENTERED, true)) {
                throw ValidationException::withMessages([
                    'accounts' => __(':account is calculated by the system. Enter the invoices, bills or stock behind it instead.', ['account' => BuiltinText::translate($account->name)]),
                ]);
            }
            $balances[$account->id] = $row['debit'] - $row['credit'];
        }

        return $balances;
    }

    /** Gives OB-0001, OB-0002... to documents typed without a number. */
    private function withNumbers(array $documents): array
    {
        $used = array_map('strtoupper', array_filter(array_column($documents, 'number')));
        $next = 0;

        return array_map(function (array $document) use ($used, &$next) {
            if (empty($document['number'])) {
                do {
                    $document['number'] = sprintf('OB-%04d', ++$next);
                } while (in_array($document['number'], $used, true));
            }

            return $document;
        }, $documents);
    }

    private function systemAccount(string $code, int $companyId): int
    {
        return $this->accounts->findByCode($code, $companyId)?->id
            ?? throw ValidationException::withMessages(['accounts' => __('Account :code is missing from the chart of accounts.', ['code' => $code])]);
    }
}
