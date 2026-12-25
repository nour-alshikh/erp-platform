<?php

namespace App\Modules\Reports\Requests;

use App\Modules\Reports\Services\SalesReportService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SalesReportRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'group' => ['sometimes', Rule::in(SalesReportService::GROUPS)],
            'from'  => ['sometimes', 'date_format:Y-m-d'],
            'to'    => ['sometimes', 'date_format:Y-m-d', 'after_or_equal:from'],
        ];
    }

    /** @return array{string, string, string} group, first day and last day */
    public function filters(): array
    {
        return [
            $this->validated('group', 'customer'),
            $this->validated('from', now()->startOfMonth()->toDateString()),
            $this->validated('to', now()->toDateString()),
        ];
    }
}
