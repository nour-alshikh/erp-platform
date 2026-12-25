<?php

namespace App\Helpers;

/**
 * Names and descriptions the system itself saved in English: the basic accounts and the automatic entries.
 * They stay as saved, and are translated when shown. A name the user typed is returned untouched.
 */
class BuiltinText
{
    private const TEXTS = [
        // Accounts
        'Assets', 'Cash', 'Bank', 'Accounts Receivable', 'Inventory', 'Vendor Advances', 'Employee Advances', 'VAT Receivable',
        'Liabilities', 'Accounts Payable', 'Customer Advances', 'Social Insurance Payable', 'Payroll Tax Payable', 'VAT Payable',
        'Equity', 'Owner Equity', 'Retained Earnings', 'Current Year Earnings', 'Revenue', 'Sales Revenue', 'POS Revenue', 'Sales Returns', 'Exchange Gains', 'Exchange Losses',
        'Fixed Assets', 'Accumulated Depreciation', 'Gain on Asset Sale', 'Depreciation Expense', 'Loss on Asset Disposal',
        'Expenses', 'Cost of Goods Sold', 'Salaries Expense', 'Rent Expense',
        // Entries. The parts of a description are joined with a dash.
        'Opening balances', 'Receipt voucher', 'Payment voucher', 'Credit note', 'Debit note', 'Credit applied', 'Advance applied',
        'Reversal', 'COGS', 'POS sale', 'POS return', 'POS cost of goods sold', 'Goods received', 'inventory purchased on account',
        'Fixed asset', 'Asset sold', 'Asset scrapped', 'Manual stock in (opening stock / adjustment)', 'Manual stock out (damage / loss / internal use)',
    ];

    public static function translate(?string $text): ?string
    {
        if ($text === null || app()->getLocale() === 'en') {
            return $text;
        }

        return implode(' — ', array_map(self::part(...), explode(' — ', $text)));
    }

    private static function part(string $part): string
    {
        return match (true) {
            // "Cash" alone is the payment method.
            $part === 'Cash'                                       => __('Cash on hand'),
            in_array($part, self::TEXTS, true)                     => __($part),
            preg_match('/^Invoice (INV-\S+)$/', $part, $m) === 1   => __('Invoice :number', ['number' => $m[1]]),
            preg_match('/^Refund for (\S+)$/', $part, $m) === 1    => __('Refund for :number', ['number' => $m[1]]),
            preg_match('#^Payroll (\d+/\d+)$#', $part, $m) === 1   => __('Payroll :month', ['month' => $m[1]]),
            preg_match('#^Depreciation (\d+/\d+)$#', $part, $m) === 1 => __('Depreciation :month', ['month' => $m[1]]),
            default                                                => $part,
        };
    }
}
