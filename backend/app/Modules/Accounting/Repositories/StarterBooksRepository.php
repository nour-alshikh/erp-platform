<?php

namespace App\Modules\Accounting\Repositories;

use App\Models\Company;
use App\Models\Scopes\CompanyScope;
use App\Modules\Accounting\Models\Account;
use App\Modules\Accounting\Models\BankAccount;
use App\Modules\Accounting\Models\Currency;

/** What every company needs before its first entry. The codes are the ones the services post to. */
class StarterBooksRepository
{
    /** The first digit gives the type, and the account that groups the others (1000, 2000...). */
    private const ACCOUNTS = [
        '1000' => 'Assets', '1010' => 'Cash', '1015' => 'Bank', '1020' => 'Accounts Receivable', '1030' => 'Inventory',
        '1040' => 'Vendor Advances', '1050' => 'Employee Advances', '1060' => 'VAT Receivable',
        '1110' => 'Fixed Assets', '1120' => 'Accumulated Depreciation',
        '2000' => 'Liabilities', '2010' => 'Accounts Payable', '2020' => 'Customer Advances', '2030' => 'Social Insurance Payable',
        '2040' => 'Payroll Tax Payable', '2050' => 'VAT Payable',
        '3000' => 'Equity', '3010' => 'Owner Equity', '3020' => 'Retained Earnings',
        '4000' => 'Revenue', '4010' => 'Sales Revenue', '4020' => 'POS Revenue', '4030' => 'Sales Returns', '4040' => 'Exchange Gains', '4110' => 'Gain on Asset Sale',
        '5000' => 'Expenses', '5010' => 'Cost of Goods Sold', '5020' => 'Salaries Expense', '5030' => 'Rent Expense', '5040' => 'Exchange Losses',
        '5110' => 'Depreciation Expense', '5120' => 'Loss on Asset Disposal', '5130' => 'Production Costs Added to Stock',
    ];

    private const TYPES = [1 => 'asset', 'liability', 'equity', 'income', 'expense'];

    private const CASH = ['1010', '1015'];

    private const CURRENCIES = [
        'EGP' => 'Egyptian Pound', 'SAR' => 'Saudi Riyal', 'AED' => 'UAE Dirham', 'KWD' => 'Kuwaiti Dinar', 'QAR' => 'Qatari Riyal',
        'BHD' => 'Bahraini Dinar', 'OMR' => 'Omani Rial', 'JOD' => 'Jordanian Dinar', 'USD' => 'US Dollar', 'EUR' => 'Euro', 'GBP' => 'Pound Sterling',
    ];

    /** Can run again: what is already there stays as it is. */
    public function createFor(Company $company): void
    {
        Currency::withoutEvents(fn () => $this->all(Currency::class)->firstOrCreate(['company_id' => $company->id, 'code' => $company->currency], [
            'name' => self::CURRENCIES[$company->currency] ?? $company->currency, 'exchange_rate' => 1, 'is_base' => true,
        ]));

        // Without events: a line per account in the activity log would hide the one that matters, the new company.
        $accounts = Account::withoutEvents(function () use ($company) {
            $created = [];
            foreach (self::ACCOUNTS as $code => $name) {
                $created[$code] = $this->all(Account::class)->firstOrCreate(['company_id' => $company->id, 'code' => $code], [
                    'name'      => $name,
                    'type'      => self::TYPES[intdiv($code, 1000)],
                    'parent_id' => $code % 1000 ? $created[$code - $code % 1000]->id : null,
                    'is_cash'   => in_array((string) $code, self::CASH, true),
                    'is_active' => true,
                ]);
            }

            return $created;
        });

        BankAccount::withoutEvents(fn () => $this->all(BankAccount::class)
            ->firstOrCreate(['company_id' => $company->id, 'account_id' => $accounts[1015]->id]));
    }

    /** The signed-in user is still working in another company. */
    private function all(string $model)
    {
        return $model::withoutGlobalScope(CompanyScope::class);
    }
}
