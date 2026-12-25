<?php

namespace App\Modules\Budgets\Requests;

use App\Modules\Settings\Repositories\Interfaces\CompanyRepositoryInterface;
use App\Rules\InCompany;
use Closure;
use Illuminate\Foundation\Http\FormRequest;

/** A financial year of the company, and optionally one branch. */
class BudgetYearRequest extends FormRequest
{
    public function rules(): array
    {
        return self::year();
    }

    public static function year(): array
    {
        return [
            'year_start' => ['bail', 'required', 'date_format:Y-m-d', 'after:2000-01-01', 'before:2100-01-01', function (string $attribute, string $value, Closure $fail) {
                if (app(CompanyRepositoryInterface::class)->findOrFail(auth()->user()->company_id)->fiscalYearStart($value) !== $value) {
                    $fail(__('This is not the first day of a financial year.'));
                }
            }],
            'branch_id' => ['nullable', 'integer', InCompany::exists('branches')],
        ];
    }
}
