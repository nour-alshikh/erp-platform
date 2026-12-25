<?php

namespace App\Modules\Budgets\Requests;

class StoreBudgetRequest extends SaveBudgetRequest
{
    public function rules(): array
    {
        return BudgetYearRequest::year() + parent::rules();
    }
}
