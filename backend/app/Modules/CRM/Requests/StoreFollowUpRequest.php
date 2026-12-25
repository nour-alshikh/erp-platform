<?php

namespace App\Modules\CRM\Requests;

use App\Rules\InCompany;

class StoreFollowUpRequest extends SaveFollowUpRequest
{
    public function rules(): array
    {
        return array_merge(parent::rules(), [
            'lead_id'        => ['nullable', 'required_without:opportunity_id', 'integer', InCompany::exists('leads')],
            'opportunity_id' => ['nullable', 'prohibits:lead_id', 'integer', InCompany::exists('opportunities')],
            // It already happened, so its date cannot be ahead.
            'is_done'        => ['sometimes', 'boolean'],
            'due_on'         => ['required', 'date_format:Y-m-d', ...($this->boolean('is_done') ? ['before_or_equal:today'] : [])],
            'result'         => ['nullable', 'string', 'max:2000'],
        ]);
    }
}
