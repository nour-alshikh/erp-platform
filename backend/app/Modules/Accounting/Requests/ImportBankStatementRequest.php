<?php

namespace App\Modules\Accounting\Requests;

use App\Modules\Accounting\Services\BankFileReader;
use Illuminate\Validation\Rule;

class ImportBankStatementRequest extends PreviewBankStatementRequest
{
    public function rules(): array
    {
        return parent::rules() + [
            'bank_account_id'   => ['required', 'integer'],
            'to_date'           => ['required', 'date_format:Y-m-d'],
            // Only for the first statement: the others start where the one before ended.
            'from_date'         => ['nullable', 'date_format:Y-m-d'],
            'opening_balance'   => ['nullable', 'integer'],
            'closing_balance'   => ['required', 'integer'],
            'header_row'        => ['required', 'integer', 'min:0', 'max:5000'],
            'date_order'        => ['required', Rule::in(BankFileReader::DATE_ORDERS)],
            'columns'           => ['required', 'array:'.implode(',', BankFileReader::ROLES)],
            'columns.*'         => ['integer', 'min:0', 'max:30', 'distinct'],
            'columns.date'      => ['required'],
            'columns.amount'    => ['required_without_all:columns.money_in,columns.money_out'],
        ];
    }

    public function messages(): array
    {
        return parent::messages() + [
            'columns.required'                    => __('Choose the column of the date.'),
            'columns.date.required'               => __('Choose the column of the date.'),
            'columns.amount.required_without_all' => __('Choose the column of the amount, or the columns of money in and money out.'),
        ];
    }

    /** A form with a file sends every number as text. */
    public function payload(): array
    {
        $data = $this->safe()->except('file');

        foreach (['bank_account_id', 'opening_balance', 'closing_balance', 'header_row'] as $field) {
            $data[$field] = (int) ($data[$field] ?? 0);
        }
        $data['columns'] = array_map('intval', $data['columns']);

        return $data;
    }
}
