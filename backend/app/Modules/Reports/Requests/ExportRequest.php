<?php

namespace App\Modules\Reports\Requests;

use App\Modules\Reports\Exports\ExportTable;
use App\Modules\Reports\Services\ExportService;
use App\Modules\Reports\Services\SalesReportService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ExportRequest extends FormRequest
{
    private ExportTable $table;

    public function authorize(ExportService $exports): bool
    {
        $this->table = $exports->find($this->route('name')) ?? abort(404);

        return $this->user()->canAny($this->table->permissions);
    }

    public function rules(): array
    {
        return [
            'format'     => ['sometimes', 'in:xlsx,csv'],
            'from'       => ['sometimes', 'date_format:Y-m-d'],
            'to'         => ['sometimes', 'date_format:Y-m-d', 'after_or_equal:from'],
            'as_of'      => ['sometimes', 'date_format:Y-m-d'],
            'date_from'  => ['sometimes', 'date_format:Y-m-d'],
            'date_to'    => ['sometimes', 'date_format:Y-m-d'],
            'group'      => ['sometimes', Rule::in(SalesReportService::GROUPS)],
            'branch_id'  => ['sometimes', 'regex:/^(none|\d+)$/'],
            'account_id' => ['sometimes', 'integer'],
            'party_id'   => ['sometimes', 'integer'],
            'budget_id'  => ['sometimes', 'integer'],
            'from_month' => ['sometimes', 'date_format:Y-m'],
            'to_month'   => ['sometimes', 'date_format:Y-m'],
        ];
    }

    public function table(): ExportTable
    {
        return $this->table;
    }

    /** The company always comes from the signed-in user. */
    public function filters(): array
    {
        return ['company_id' => $this->user()->company_id] + array_filter($this->query(), fn ($value) => filled($value));
    }
}
