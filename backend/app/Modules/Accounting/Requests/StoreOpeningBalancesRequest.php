<?php

namespace App\Modules\Accounting\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreOpeningBalancesRequest extends FormRequest
{
    /** Largest amount and unit cost in cents, so totals always fit in an integer column. */
    private const MAX_AMOUNT = 1_000_000_000_000;

    private const MAX_COST = 10_000_000_000;

    public function rules(): array
    {
        return [
            'date'                  => ['required', 'date_format:Y-m-d', 'before_or_equal:today'],

            'accounts'              => ['nullable', 'array', 'max:500'],
            'accounts.*.account_id' => ['required', 'integer', 'distinct', $this->own('accounts')->where('is_active', true)],
            'accounts.*.debit'      => ['required', 'integer', 'min:0', 'max:'.self::MAX_AMOUNT],
            'accounts.*.credit'     => ['required', 'integer', 'min:0', 'max:'.self::MAX_AMOUNT],

            ...$this->documents('invoices', 'customers', 'invoice_number'),
            ...$this->documents('bills', 'vendors', 'bill_number', 'vendor_bills'),

            'stock'                 => ['nullable', 'array', 'max:2000'],
            'stock.*.product_id'    => ['required', 'integer', $this->own('products')],
            'stock.*.warehouse_id'  => ['required', 'integer', $this->own('warehouses')],
            'stock.*.qty'           => ['required', 'integer', 'min:1', 'max:1000000'],
            'stock.*.unit_cost'     => ['required', 'integer', 'min:0', 'max:'.self::MAX_COST],
        ];
    }

    public function messages(): array
    {
        return [
            'date.before_or_equal'       => __('The opening date cannot be in the future.'),
            '*.*.date.before_or_equal'   => __('Invoices and bills cannot be dated after the opening date.'),
            '*.*.due_date.after_or_equal' => __('The due date cannot be before the document date.'),
            '*.*.number.unique'          => __('The number :input is already used.'),
            '*.*.number.distinct'        => __('The number :input is entered twice.'),
        ];
    }

    private function documents(string $key, string $parties, string $numberColumn, ?string $table = null): array
    {
        return [
            $key                => ['nullable', 'array', 'max:2000'],
            "$key.*.party_id"   => ['required', 'integer', $this->own($parties)],
            "$key.*.number"     => [
                'nullable', 'string', 'max:50', 'distinct:ignore_case',
                Rule::unique($table ?? $key, $numberColumn)->where('company_id', $this->user()->company_id),
            ],
            "$key.*.date"       => ['required', 'date_format:Y-m-d', 'before_or_equal:date'],
            "$key.*.due_date"   => ['nullable', 'date_format:Y-m-d', "after_or_equal:$key.*.date"],
            "$key.*.amount"     => ['required', 'integer', 'min:1', 'max:'.self::MAX_AMOUNT],
        ];
    }

    private function own(string $table)
    {
        return Rule::exists($table, 'id')->where('company_id', $this->user()->company_id)->whereNull('deleted_at');
    }
}
