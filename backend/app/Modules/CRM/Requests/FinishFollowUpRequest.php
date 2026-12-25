<?php

namespace App\Modules\CRM\Requests;

use App\Modules\CRM\Models\FollowUp;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class FinishFollowUpRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'result'      => ['nullable', 'string', 'max:2000'],
            // The one after it, planned at the same time.
            'next'        => ['nullable', 'array:type,due_on,notes'],
            'next.type'   => ['required_with:next', Rule::in(FollowUp::TYPES)],
            'next.due_on' => ['required_with:next', 'date_format:Y-m-d', 'after_or_equal:today'],
            'next.notes'  => ['nullable', 'string', 'max:2000'],
        ];
    }
}
