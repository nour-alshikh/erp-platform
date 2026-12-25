<?php

namespace App\Modules\Budgets\Requests;

use Illuminate\Foundation\Http\FormRequest;

class CompareBudgetRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'budget_id'  => ['nullable', 'integer'],
            'from_month' => ['nullable', 'date_format:Y-m'],
            'to_month'   => ['nullable', 'date_format:Y-m', 'after_or_equal:from_month'],
        ];
    }
}
