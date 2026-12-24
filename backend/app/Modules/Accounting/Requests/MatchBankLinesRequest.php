<?php

namespace App\Modules\Accounting\Requests;

use Illuminate\Foundation\Http\FormRequest;

class MatchBankLinesRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            // One side can be empty: a payment and its reversal cancel each other without the bank.
            'bank_line_ids'   => ['required_without:book_line_ids', 'array', 'max:500'],
            'bank_line_ids.*' => ['integer', 'distinct'],
            'book_line_ids'   => ['required_without:bank_line_ids', 'array', 'max:500'],
            'book_line_ids.*' => ['integer', 'distinct'],
        ];
    }
}
