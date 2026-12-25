<?php

namespace App\Modules\CRM\Requests;

use App\Modules\CRM\Models\Opportunity;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class OpportunityStageRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'stage'       => ['required', Rule::in(Opportunity::STAGES)],
            'lost_reason' => ['nullable', 'required_if:stage,lost', 'string', 'max:255'],
        ];
    }
}
